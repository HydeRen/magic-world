export function setup({net,inside,toast,show}){
  const $=id=>document.getElementById(id);
  const send=(action,data={})=>net.sendEvent({type:'club',action,...data});
  const panel=$('clubView'),list=$('people'),wall=$('wall');
  const peers=new Map(),muted=new Set();
  let mic,eligible=new Set(),generation=0;
  function row(parent,text){
    const r=document.createElement('div');r.textContent=text;parent.append(r);return r;
  }
  function button(parent,text,fn){
    const b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);
  }
  function people(users){
    list.replaceChildren();
    for(const u of users){
      const r=row(list,`${u.name} · ${u.online?(u.hall?'城堡':'广场'):'离线'} `);
      const act=(a,text)=>send(a,{to:u.id,text});
      if(u.status==='block'){button(r,'取消屏蔽',()=>act('remove'));continue;}
      if(u.status==='friend'){
        if(u.online){
          button(r,'私聊',()=>{const s=prompt('仅好友可见，文字会由管理员保存');if(s)act('dm',s)});
          button(r,'邀请集合',()=>act('invite'));
        }
        button(r,'删除好友',()=>act('remove'));
      }else if(u.status==='ask')button(r,'撤销申请',()=>act('remove'));
      else{
        button(r,u.status==='incoming'?'接受申请':'加好友',()=>act('add'));
        if(u.status==='incoming')button(r,'拒绝',()=>act('remove'));
      }
      button(r,muted.has(u.id)?'恢复声音':'静音',e=>{
        if(muted.has(u.id))muted.delete(u.id);else muted.add(u.id);
        e.target.textContent=muted.has(u.id)?'恢复声音':'静音';
        if(peers.has(u.id))peers.get(u.id).audio.muted=muted.has(u.id);
      });
      button(r,'屏蔽',()=>act('block'));
    }
    if(!users.length)row(list,'暂无其他玩家在线');
  }
  function posts(items){
    wall.replaceChildren();
    for(const p of items){
      const r=row(wall,p.name+'：'+p.body);
      button(r,'♥ '+p.likes,()=>send('like',{post:p.id}));
      button(r,'评论',()=>{const text=prompt('写下公开评论');if(text)send('reply',{post:p.id,text})});
      for(const c of p.replies)row(r,'↳ '+c.name+'：'+c.body);
    }
    if(!items.length)row(wall,'还没有创意，来发布第一条吧。');
  }
  function open(tab){
    for(const el of panel.children)el.hidden=el.id!==tab;
    panel.hidden=!tab;$('talk').hidden=!!tab;
    if(tab==='friends')send('people');
    if(tab==='castle')send('wall');
  }
  for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>open(b.dataset.tab);
  $('chatBox').addEventListener('close',()=>open(''));
  $('newIdea').onclick=()=>{const text=prompt('公开发布到城堡创意墙，最多 160 字');if(text)send('idea',{text})};
  $('refreshWall').onclick=()=>send('wall');
  for(const action of ['stage','perform','clap'])$(action).onclick=()=>{send(action);$('chatBox').close()};
  function drop(id){
    const p=peers.get(id);if(!p)return;
    peers.delete(id);p.pc.close();p.audio.remove();p.audio.srcObject=null;
  }
  const signal=(to,data)=>send('signal',{to,data});
  async function connect(id,offer){
    if(!mic||peers.has(id))return;
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    const audio=new Audio();audio.autoplay=true;audio.muted=muted.has(id);
    peers.set(id,{pc,audio,queue:[]});
    pc.ontrack=e=>{audio.srcObject=e.streams[0];audio.play().catch(()=>toast('点聊天中的「播放语音」启用声音'))};
    pc.onicecandidate=e=>{if(e.candidate)signal(id,{type:'candidate',value:e.candidate})};
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed' && peers.get(id)?.pc===pc){
        drop(id);toast('语音连接失败，请检查网络');
      }
    };
    pc.addTrack(mic.getAudioTracks()[0],mic);
    if(offer){
      await pc.setLocalDescription(await pc.createOffer());signal(id,pc.localDescription);
    }
  }
  async function incoming({from,data}){
    if(!mic)return;
    if(data.type==='offer'&&from<net.myId){
      drop(from);await connect(from,false);
    }
    const p=peers.get(from);if(!p)return;
    if(data.type==='candidate'){
      if(!p.pc.remoteDescription)p.queue.push(data.value);
      else await p.pc.addIceCandidate(data.value);
      return;
    }
    await p.pc.setRemoteDescription(data);
    for(const c of p.queue.splice(0))await p.pc.addIceCandidate(c);
    if(data.type==='offer'){
      await p.pc.setLocalDescription(await p.pc.createAnswer());signal(from,p.pc.localDescription);
    }
  }
  function stop(){
    generation++;
    if(mic){mic.getTracks().forEach(t=>t.stop());if(net.isConnected())send('voice',{on:false})}
    mic=null;eligible.clear();
    for(const id of peers.keys())drop(id);
    $('voice').textContent='加入语音';$('ptt').hidden=true;
  }
  $('voice').onclick=async()=>{
    if(mic)return stop();
    const token=++generation;
    try{
      const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(token!==generation){s.getTracks().forEach(t=>t.stop());return;}
      mic=s;mic.getAudioTracks()[0].enabled=false;
      send('voice',{on:true});$('ptt').hidden=false;$('voice').textContent='退出语音';
    }catch{$('voice').textContent='无法使用麦克风 · 重试'}
  };
  $('listen').onclick=()=>{for(const p of peers.values())p.audio.play().catch(()=>{})};
  const ptt=$('ptt');
  ptt.onpointerdown=e=>{
    if(!mic)return;
    ptt.setPointerCapture(e.pointerId);mic.getAudioTracks()[0].enabled=true;ptt.textContent='正在说话';
  };
  function quiet(){if(mic)mic.getAudioTracks()[0].enabled=false;ptt.textContent='按住说话'}
  ptt.onlostpointercapture=ptt.onpointercancel=ptt.onpointerup=quiet;
  window.addEventListener('blur',quiet);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet()});
  function receive(m){
    if(m.type==='people')people(m.list);
    if(m.type==='wall'&&inside())posts(m.posts);
    if(m.type==='dm'){
      const el=$('privateLog');row(el,m.name+'：'+m.text);
      if(el.children.length>50)el.firstChild.remove();
      $('friendsTab').textContent='好友 •';$('btnChat').classList.add('unread');
    }
    if(m.type==='show'&&inside())show(m);
    if(m.type==='signal')incoming(m).catch(()=>drop(m.from));
    if(m.type==='snapshot'&&mic){
      const next=new Set(m.players.filter(p=>p.voice).map(p=>p.id));
      for(const id of peers.keys())if(!next.has(id))drop(id);
      for(const id of next)if(!eligible.has(id)&&net.myId<id)connect(id,true).catch(()=>drop(id));
      eligible=next;
    }
  }
  return {receive,stop};
}
