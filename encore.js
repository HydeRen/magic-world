import {fateUI} from './fate.js?v=20';
import * as T from 'three';
import {styleActor,makeStage,dropStyle} from './regalia.js?v=20';

const $=s=>document.querySelector(s),esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const acts=['捣蛋鸽','偷食材的小贼','精英方块','谢幕人','夜幕公爵'];
export function encoreUI({send,reset,hero,create,wear,shop,toast}){
  const panel=document.createElement('dialog'),hud=document.createElement('aside');
  panel.id='encore';hud.id='actHud';hud.hidden=true;
  document.body.append(panel,hud);
  let state,lobby,page='home',tab='title',selected='',catalog,stage,mirror,angle=-.38,drag=null,loading=false,last=0,hidden=false,preview=null;
  try{hidden=localStorage.getItem('mwHideRegalia')==='1'}catch{}
  const setting=$('#hideRegalia');
  setting.checked=hidden;
  setting.onchange=()=>{
    hidden=setting.checked;try{localStorage.setItem('mwHideRegalia',hidden?'1':'0')}catch{}
  };
  const cmd=(action,id=state?.id)=>send({type:'encore',action,id,wave:state?.wave});
  const style=(action,params={})=>send({type:'glory',action,...params});
  const button=(action,name,cls='',off=false)=>'<button type="button" class="'+cls+'" data-do="'+action+'" '+(off?'disabled':'')+'>'+name+'</button>';
  function frame(title,sub,body,closable=true){
    if(!panel.open){reset();panel.showModal()}
    panel.innerHTML='<header><div><small>'+sub+'</small><h2>'+title+'</h2></div>'+(closable?button('close','关闭','x'):'')+'</header>'+body;
  }
  function home(){
    page='home';
    frame('魔术师的加演','英灵祭坛　 /　秘境印章 '+(lobby?.stamps??'…'),
      '<div class="bill"><div class="proscenium"><div class="crest">♠</div><strong>五幕挑战</strong><span>1 至 4 人 · 免费入场</span></div>'+
      '<div class="program">'+acts.map((name,i)=>'<div><i>'+['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'][i]+'</i>'+name+'<b>'+['','可带走 2 枚','','可带走 5 枚','通关 8 枚'][i]+'</b></div>').join('')+
      '<p>每幕结束回满血。第二、四幕可各自领奖离开。全队倒下不掉金币，暂存印章清零。药水正常消耗。</p></div></div>'+
      '<footer>'+button('solo','单人挑战','gold')+button('create','创建队伍')+button('joinList','加入队伍')+button('board','秘境榜')+button('catalog','印章兑换')+'</footer>');
  }
  function listing(board){
    page=board?'board':'joinList';
    const rows=(board?lobby?.board:lobby?.available)||[];
    frame(board?'秘境排行榜':'加入队伍',board?'按通关次数、最快用时排名':'同在祭坛的朋友可直接加入',
      '<div class="roster">'+(rows.length?rows.map((v,i)=>'<div><b>'+(i+1)+'　'+esc(v.name)+'</b>'+(board?
        '<span>'+v.wins+' 次　'+(v.best/1000).toFixed(1)+' 秒</span>':button('join/'+v.id,'加入　'+v.count+'/4'))+'</div>').join(''):
        '<p>'+(board?'还没有人完成第五幕。':'暂时没有等待中的队伍，自己开一队吧。')+'</p>')+'</div>'+
      '<footer>'+button('home','返回')+button('refresh','刷新')+(board?'':button('create','创建队伍','gold'))+'</footer>');
  }
  function party(){
    const r=state;
    if(r.phase==='lobby'){
      page='party';frame('等待开场','队伍　'+r.team.length+' / 4',
        '<div class="roster">'+r.team.map((m,i)=>'<div>'+esc(m.name)+'<b>'+(i?'已加入':'队长')+'</b></div>').join('')+
        '<p>队友靠近祭坛水晶，点「加入队伍」。所有人留在祭坛，队长可随时开场。</p></div>'+
        '<footer>'+button('leave','退出队伍')+(r.host?button('start','开始加演','gold'):'等待队长开始')+'</footer>',false);
      return;
    }
    hud.hidden=false;
    const text='第 '+r.wave+' 幕　'+acts[r.wave-1]+'　◆ '+r.carried+'　'+(r.phase==='rest'?'下一幕 ':'' )+r.seconds+'s';
    if(!hud.firstChild)hud.innerHTML='<span></span>'+button('quit','离开')+'<small></small>';
    hud.querySelector('span').textContent=text;
    hud.querySelector('small').textContent=r.team.map(m=>m.name+' '+(m.away?'重连中':m.hp?m.hp+'/'+m.max:'倒下')).join('　');
    if(r.phase==='choice'){
      const summary=r.team.map(m=>esc(m.name)+(m.ready?' ✓':'')).join('　');
      if(page!=='choice'||!panel.open||panel.dataset.ready!==String(r.ready)){
        page='choice';panel.dataset.ready=String(r.ready);
        frame('带走印章，还是继续？','第 '+r.wave+' 幕落幕',
          '<div class="roster"><strong>◆ 暂存 '+r.carried+' 枚印章</strong><p>继续挑战，通关共得 8 枚。全队倒下会失去暂存印章，未选择时自动领奖。</p><p id="whoNext"></p></div>'+
          '<footer>'+button('leave','带走 '+r.carried+' 枚','gold')+button('continue',r.ready?'等待队友':'继续加演','',r.ready)+'</footer>',false);
      }
      $('#whoNext').innerHTML=summary+'　·　'+r.seconds+' 秒';
    }else if(page!=='quit'){if(panel.open)panel.close();page='play'}
  }
  function catalogue(){
    if(!catalog)return;
    page='catalog';
    const {items,look,owned,forge,gold,stamps}=catalog;
    const isForge=tab==='forge',next=forge[look.plus];
    const options=items.filter(i=>i.slot===tab);
    const item=options.find(i=>i.id===selected)||options.find(i=>i.id===look[tab])||options[0];
    selected=item?.id||'';
    preview={...look};
    if(isForge)preview.plus=Math.min(5,look.plus+1);else preview[tab]=selected;
    const old=$('#encore .strip')?.scrollTop||0;
    const have=owned.includes(selected),locked=item?.rule&&!have;
    let fee=isForge?next:[item.gold,item.stamps];
    const price=([money,tickets])=>money.toLocaleString()+' 金币'+(tickets?' ＋ '+tickets+' 枚印章':'');
    const poor=fee&&(gold<fee[0]||stamps<fee[1]);
    const labels={title:'称号',ring:'光环',trail:'拖尾',forge:'武器强化'};
    const location=shop();
    let help='',action='',disabled=false;
    if(isForge){
      help=next?price(next)+'，成功率 100%':'强化已满级';
      action='强化到 +'+preview.plus;
      if(!next){action='已满级';disabled=true}
      else if(!location.forge){help+=' · 前往装备店';disabled=true}
    }else if(have){
      action=look[tab]===selected?'卸下':'佩戴';help=item.rule||'已拥有';
    }else if(locked){help=item.rule;action='未解锁';disabled=true}
    else{
      help=price(fee);action='购买并佩戴';
      if(!location.buy){help+=' · 前往服饰店或祭坛';disabled=true}
    }
    if(poor&&!have&&!locked){disabled=true;action='余额不足'}
    const row=(id,name,tip,active)=>button('pick/'+id,'<b>'+name+'</b><small>'+tip+'</small>',active?'chosen':'');
    const lineup=isForge?forge.map(([v,n],i)=>row(i,'+'+(i+1)+'　'+['杖头发光','星屑闪烁','粒子环绕','挥动拖尾','专属光轨'][i],look.plus>i?'已强化':price([v,n]),(selected===''?preview.plus:+selected+1)===i+1)).join(''):
      options.map(i=>row(i.id,i.name,look[tab]===i.id?'使用中':owned.includes(i.id)?'已解锁':i.rule||price([i.gold,i.stamps]),selected===i.id)).join('');
    frame('荣耀衣橱',gold.toLocaleString()+' 金币　◆ '+stamps+' 枚印章　通关 '+catalog.wins+' 次',
      '<nav>'+Object.keys(labels).map(k=>button('tab/'+k,labels[k],tab===k?'chosen':'')).join('')+'</nav>'+
      '<div class="fitting"><div class="mirror"><div id="mirror19"></div><span>'+(isForge?'武器栏 +'+look.plus+'　攻击 +'+(look.plus*2)+' · 换杖保留':'免费试穿 · 拖动旋转')+'</span></div>'+
      '<div class="strip">'+lineup+'</div></div><footer><span id="gloryHint">'+help+'</span>'+
      button('commit',action,'gold',disabled||loading)+'</footer>');
    const strip=$('#encore .strip'),chosen=strip.querySelector('.chosen');
    strip.scrollTop=old;
    if(chosen&&!old)strip.scrollTop=Math.max(0,chosen.getBoundingClientRect().top-strip.getBoundingClientRect().top-(strip.clientHeight-chosen.offsetHeight)/2);
    const el=$('#mirror19');
    el.onpointerdown=e=>{drag=e.clientX;el.setPointerCapture(e.pointerId)};
    el.onpointermove=e=>{if(drag!=null){angle+=(e.clientX-drag)*.019;drag=e.clientX}};
    el.onlostpointercapture=()=>drag=null;
    if(!mirror){
      const scene=new T.Scene(),cam=new T.OrthographicCamera(-2.55,2.55,2.55,-2.55,.1,25);
      cam.position.set(0,4.65,8);cam.lookAt(0,1.82,0);
      const lamp=new T.DirectionalLight(0xffedd4,2.25);lamp.position.set(3,6,4);
      const w=create();scene.add(w.root,lamp,new T.HemisphereLight(0xfffeff,0xb9a4ff,1.95));
      w.label.visible=false;w.arm.rotation.z=.45;
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setSize(440,440,false);
      mirror={renderer,w,scene,cam};
    }
    wear(mirror.w);mirror.w.glory=preview;el.replaceChildren(mirror.renderer.domElement);
  }
  function wardrobe(k){
    reset();page='catalog';selected='';catalog=null;loading=false;tab=k;angle=-.38;
    frame('荣耀衣橱','读取中','<p>正在取出藏品…</p>');style('list');
  }
  function click(e){
    const b=e.target.closest('[data-do]');if(!b)return;
    const [a,id]=b.dataset.do.split('/');
    if(a==='close'){panel.close();return}
    if(a==='home'){home();cmd('list');return}
    if(a==='joinList'||a==='board'){listing(a==='board');cmd('list');return}
    if(a==='refresh'){cmd('list');return}
    if(a==='catalog'){wardrobe('ring');return}
    if(a==='quit'){
      if(state?.phase==='choice'){party();return}
      page='quit';frame('提前离开？','魔术师的加演','<p>离开会失去本局暂存的印章。原有金币保留，已用药水不退还。</p><footer>'+button('leave','确定离开')+button('play','继续战斗','gold')+'</footer>');return
    }
    if(a==='play'){page='play';panel.close();return}
    if(a==='tab'){tab=id;selected='';$('#encore .strip').scrollTop=0;catalogue();return}
    if(a==='pick'){
      if(tab==='forge'){
        const buyButton=panel.querySelector('[data-do=commit]');
        if(buyButton.dataset.sure){delete buyButton.dataset.sure;buyButton.textContent='强化到 +'+(catalog.look.plus+1)}
        preview.plus=Number(id)+1;
        for(const el of panel.querySelectorAll('.strip button'))el.classList.toggle('chosen',el===b);
        $('#gloryHint').textContent='预览 +'+preview.plus+' · 每次强化只升一级，攻击 +2';return;
      }
      selected=id;catalogue();return;
    }
    if(a==='commit'){
      if(loading)return;
      const g=catalog,forge=tab==='forge',buy=!g.owned.includes(selected);
      if((forge||buy)&&!b.dataset.sure){
        b.textContent='确认支付';b.dataset.sure='1';
        const cost=forge?g.forge[g.look.plus]:[g.items.find(i=>i.id===selected).gold,g.items.find(i=>i.id===selected).stamps];
        $('#gloryHint').textContent=(forge?'升至 +'+(g.look.plus+1)+' · ':'')+cost[0].toLocaleString()+' 金币 ＋ '+cost[1]+' 枚印章';
        return;
      }
      b.disabled=true;loading=true;
      if(forge)style('forge',{level:g.look.plus});
      else style(g.look[tab]===selected?'clear':buy?'buy':'wear',{slot:tab,id:selected});
      return;
    }
    cmd(a,id);
  }
  const fate=fateUI({hero,reset,toast,send,wardrobe,old(){lobby=null;home();cmd('list')}});
  panel.addEventListener('click',click);hud.addEventListener('click',click);
  panel.oncancel=e=>{if(['choice','party'].includes(page))e.preventDefault()};
  panel.onclose=()=>{drag=null;if(page==='quit')page='play'};
  return {
    wardrobe,get blocked(){return panel.open||fate.open},get hide(){return hidden},
    open(){fate.menu()},
    map(inRun,scene,solo){
      fate.map(scene,solo);
      if(inRun&&!stage)stage=makeStage(scene);
      if(stage)stage.visible=inRun;
      if(!inRun)hud.hidden=true;
    },
    reset(){fate.clear();state=null;panel.close();hud.hidden=true;page='home'},
    on(m){
      if(m.type?.startsWith('fate'))return fate.on(m);
      if(m.type==='encoreNotice'){
        if(panel.open&&['home','joinList','board'].includes(page)){
          let note=panel.querySelector('[role=status]');
          if(!note){note=document.createElement('p');note.setAttribute('role','status');panel.querySelector('header').after(note)}
          note.textContent=m.text;
        }else toast(m.text);
      }else if(m.type==='encoreList'){
        lobby=m;if(panel.open){if(page==='home')home();else if(['board','joinList'].includes(page))listing(page==='board')}
      }else if(m.type==='encoreState'){state=m;party()}
      else if(m.type==='encoreEnd'){this.reset();toast(m.reason+(m.reward?' · 获得 '+m.reward+' 枚印章':''))}
      else if(m.type==='glory'){
        loading=false;catalog=m;hero.glory=m.look;
        if(page==='catalog'&&panel.open){catalogue();if(m.message)$('#gloryHint').textContent=m.message}
      }else return false;
      return true;
    },
    frame(t){
      fate.frame(t);
      if(!mirror||!panel.open||page!=='catalog'||!$('#mirror19')||t-last<.04)return;
      last=t;
      const {w,scene,cam,renderer}=mirror;
      w.root.rotation.y=angle;w.arm.rotation.x=Math.sin(t*2)*.32;
      styleActor(w,scene,t,0,true,false,true);renderer.render(scene,cam);
    }
  };
}
