import {fateUI} from './fate.js?v=20';
import {makeStage} from './regalia.js?v=22';

const $=s=>document.querySelector(s),esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const acts=['捣蛋鸽','偷食材的小贼','精英方块','谢幕人','夜幕公爵'];
export function encoreUI({send,reset,hero,toast,catalog:openCatalog}){
  const panel=document.createElement('dialog'),hud=document.createElement('aside');
  panel.id='encore';hud.id='actHud';hud.hidden=true;
  document.body.append(panel,hud);
  let state,lobby,page='home',stage,hidden=false;
  try{hidden=localStorage.getItem('mwHideRegalia')==='1'}catch{}
  const setting=$('#hideRegalia');
  setting.checked=hidden;
  setting.onchange=()=>{
    hidden=setting.checked;try{localStorage.setItem('mwHideRegalia',hidden?'1':'0')}catch{}
  };
  const cmd=(action,id=state?.id)=>send({type:'encore',action,id,wave:state?.wave});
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
  function wardrobe(){panel.close();reset();openCatalog()}
  function click(e){
    const b=e.target.closest('[data-do]');if(!b)return;
    const [a,id]=b.dataset.do.split('/');
    if(a==='close'){panel.close();return}
    if(a==='home'){home();cmd('list');return}
    if(a==='joinList'||a==='board'){listing(a==='board');cmd('list');return}
    if(a==='refresh'){cmd('list');return}
    if(a==='catalog'){wardrobe();return}
    if(a==='quit'){
      if(state?.phase==='choice'){party();return}
      page='quit';frame('提前离开？','魔术师的加演','<p>离开会失去本局暂存的印章。原有金币保留，已用药水不退还。</p><footer>'+button('leave','确定离开')+button('play','继续战斗','gold')+'</footer>');return
    }
    if(a==='play'){page='play';panel.close();return}
    cmd(a,id);
  }
  const fate=fateUI({hero,reset,toast,send,wardrobe,old(){lobby=null;home();cmd('list')}});
  panel.addEventListener('click',click);hud.addEventListener('click',click);
  panel.oncancel=e=>{if(['choice','party'].includes(page))e.preventDefault()};
  panel.onclose=()=>{if(page==='quit')page='play'};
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
        hero.glory=m.look;
      }else return false;
      return true;
    },
    frame(t){
      fate.frame(t);
    }
  };
}
