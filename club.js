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
  function compose(label, submit){
    $('chatComposer')?.remove();
    const form=document.createElement('form'),field=document.createElement('input');
    form.id='chatComposer';field.maxLength=160;field.placeholder=label;field.setAttribute('aria-label',label);
    form.append(field);
    const sendButton=document.createElement('button');sendButton.textContent='发送';form.append(sendButton);
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消';
    cancel.onclick=()=>form.remove();form.append(cancel);
    form.onsubmit=e=>{e.preventDefault();const s=field.value.trim();if(s){submit(s);form.remove()}};
    panel.prepend(form);panel.scrollTop=0;field.focus();
  }
  function people(users){
    list.replaceChildren();
    for(const u of users){
      const r=row(list,`${u.name} · ${u.online?(u.room==='veil'?'幻术大陆':u.hall?'城堡':'广场'):'离线'} `);
      const act=(a,text)=>send(a,{to:u.id,text});
      if(u.status==='block'){button(r,'取消屏蔽',()=>act('remove'));continue;}
      if(u.status==='friend'){
        if(u.online){
          button(r,'私聊',()=>compose('私聊 '+u.name,s=>act('dm',s)));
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
      button(r,'评论',()=>compose('写下公开评论',text=>send('reply',{post:p.id,text})));
      for(const c of p.replies)row(r,'↳ '+c.name+'：'+c.body);
    }
    if(!items.length)row(wall,'还没有创意，来发布第一条吧。');
  }
  function open(tab){
    for(const b of document.querySelectorAll('#chatBox [data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
    $('chatComposer')?.remove();
    for(const el of panel.children)el.hidden=el.id!==tab;
    panel.hidden=!tab;$('talk').hidden=!!tab;
    if(tab==='friends'){$('friendsTab').textContent='好友';send('people')}
    if(tab==='castle')send('wall');
  }
  for(const b of document.querySelectorAll('#chatBox [data-tab]'))b.onclick=()=>open(b.dataset.tab);
  open('');
  $('chatBox').addEventListener('close',()=>open(''));
  $('newIdea').onclick=()=>compose('公开发布到城堡创意墙，最多 160 字',text=>send('idea',{text}));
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

export function createChat({myId,connected,send,interrupt,allowed,projected,camera,rootFor}){
const chatBox=document.getElementById('chatBox'), chatText=document.getElementById('chatText');
const chatLog=document.getElementById('chatLog'), chatButton=document.getElementById('btnChat');
const bubbles=new Map();
function openChat(){
  if(!allowed()||chatBox.open)return;
  interrupt();
  chatButton.classList.remove('unread');
  chatBox.showModal();
  chatLog.scrollTop=chatLog.scrollHeight;
  if(!matchMedia('(pointer:coarse)').matches) chatText.focus();
}
const chatKind=document.getElementById('chatKind'), chatError=document.getElementById('chatError');
let pendingChat=null;
function sendChat(text,kind=chatKind.value){
  if(pendingChat || !text.trim() || !connected()) return;
  chatError.textContent='';
  pendingChat={text,kind};
  send({type:'chat',text,kind});
}
chatButton.onclick=openChat;
document.getElementById('closeChat').onclick=()=>chatBox.close();
document.getElementById('chatForm').onsubmit=e=>{ e.preventDefault(); sendChat(chatText.value); };
document.getElementById('quickChat').onclick=e=>{
  if(e.target.tagName==='BUTTON') sendChat(e.target.textContent,'quick');
};
function receiveChat(data){
  if(data.from===myId() && pendingChat && data.kind!=='special'){
    if(pendingChat.kind!=='quick' && chatText.value===pendingChat.text){
      chatText.value='';
      chatKind.value='chat';
    }
    pendingChat=null;
    chatBox.close();
  }
  const row=document.createElement('div'), name=document.createElement('b');
  const tag=data.kind==='idea'?'【想法】':data.kind==='suggestion'?'【建议】':'';
  name.textContent=tag+data.name+'：';
  row.append(name,document.createTextNode(data.text));
  chatLog.append(row);
  if(chatLog.childElementCount>50) chatLog.firstChild.remove();
  chatLog.scrollTop=chatLog.scrollHeight;
  const feed=document.getElementById('chatFeed');
  if(feed){
    const line=document.createElement('div');
    line.className='feedLine'+(data.from===myId()?' self':'');
    const fname=document.createElement('b');
    fname.textContent=tag+data.name+'：';
    line.append(fname,document.createTextNode(data.text));
    feed.append(line);
    while(feed.childElementCount>6)feed.firstChild.remove();
    [...feed.children].forEach((el,i)=>{ el.style.opacity=(0.45+0.11*i).toFixed(2); });
  }
  if(!chatBox.open && data.from!==myId()) chatButton.classList.add('unread');
  const el=bubbles.get(data.from)?.el || document.createElement('div');
  el.className='speech';
  el.textContent=data.text;
  el.hidden=true;
  document.body.append(el);
  bubbles.set(data.from,{el,until:performance.now()+5000});
}
function updateBubbles(){
  for(const [id,b] of bubbles){
    const root=rootFor(id);
    if(performance.now()>b.until){ b.el.remove(); bubbles.delete(id); continue; }
    if(!root||!root.visible){b.el.hidden=true;continue}
    projected.copy(root.position); projected.y+=4;
    projected.project(camera);
    b.el.hidden=Math.abs(projected.z)>1 || Math.abs(projected.x)>1 || Math.abs(projected.y)>1;
    b.el.style.left=`${(1+projected.x)*50}%`;
    b.el.style.top=`${(1-projected.y)*50}%`;
  }
}
  function error(text){pendingChat=null;chatError.textContent=text}
  function reset(){
    error('');chatBox.close();chatLog.replaceChildren();chatButton.classList.remove('unread');
    document.getElementById('chatFeed')?.replaceChildren();
    for(const b of bubbles.values())b.el.remove();
    bubbles.clear();
  }
  return {chatBox,chatText,bubbles,openChat,receiveChat,updateBubbles,error,reset};
}
