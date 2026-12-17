import * as T from 'three';
const rarity=['普通','稀有','史诗','传说','王牌'];
const names=['初见','暗潮','逆转','终局'];
const safe=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const btn=(a,t,cl='',disabled=false)=>'<button data-f="'+a+'" class="'+cl+'" '+(disabled?'disabled':'')+'>'+t+'</button>';
const clock=ms=>Math.floor(ms/60000)+' 分 '+Math.floor(ms/1000)%60+' 秒';
export function fateUI({hero,send,reset,toast,old,wardrobe}){
  const d=document.createElement('dialog'),h=document.createElement('aside');
  d.id='fate';h.id='fateHud';h.hidden=true;document.body.append(d,h);
  let s,stop=0,until=0,view,fx;
  function frame(key,label,title,body,exit='close'){
    view=key;
    if(!d.open){reset();d.showModal()}
    d.innerHTML='<div class="fHead"><div><small>'+label+'</small><h2>'+title+'</h2></div>'+
      (exit?btn(exit,exit==='close'?'关闭':'返回'):'<strong id="fTime" role="timer"></strong>')+'</div>'+body+'<output role="status"></output>';
  }
  function menu(){
    frame('menu','英灵祭坛　/　选择节目','魔术秘境',
      '<div class="tickets">'+btn('old','<em>♠</em><b>魔术师的加演</b><span>1 至 5 人 · 五幕挑战</span><strong>组队或单人　→</strong>','ticket')+
      btn('intro','<em>✦</em><b>命运魔境</b><span>单人 · 随机二十层</span><strong>抽牌闯关　→</strong>','ticket solo')+'</div><footer>'+btn('wardrobe','印章兑换')+btn('board','魔境榜')+'</footer>');
  }
  function intro(){
    frame('intro','单人　/　每局从第一层开始','命运魔境',
      '<div class="paths">'+[3,8,15,30].map((n,i)=>'<div><small>第 '+(i+1)*5+' 层</small><b>◆ '+n+'</b></div>').join('')+'</div>'+
      '<p>每过一层，翻三张牌，选一张带进下一层。每五层击败首领，累计印章立即入账，失败也保留。</p>'+
      '<p>每局有 3 瓶专用药水。普通战后恢复 15% 生命，首领战后回满。注意怪物名字上的能力和地面的危险圈。</p>'+
      '<small>首次通关得「命运掌控者」。通关 5、10、20 次解锁限定光环、拖尾及称号。局内能力在离场时清空。</small>'+
      '<footer>'+btn('board','魔境榜')+btn('start','免费挑战　→','brass')+'</footer>','menu');
  }
  function cards(){
    const label='第 '+s.floor+' 层已通过　/　◆ '+s.bank+' 已入账';
    frame('draft',label,'选一张命运牌',
      '<div class="hand">'+s.cards.map((c,i)=>btn('choose/'+i,
        '<span class="rank">'+rarity[c.tier]+'</span><em>'+c.suit+'</em><b>'+c.name+'</b><span>'+c.tip+'</span>',
        'tarot tier'+c.tier+('♥♦'.includes(c.suit)?' red':''))).join('')+'</div>'+
      '<small>'+(s.kind||s.curse?s.message+'　':'')+'倒计时结束自动选第一张</small>'+
      '<footer><span>'+s.gold.toLocaleString()+' 金币</span>'+btn('roll','换三张 · 1000 金币','',s.gold<1000)+btn('quit','收工')+'</footer>','');
    tick();
  }
  function event(){
    const [title,desc,...choices]=s.event;
    frame('event','第 '+s.floor+' 层　/　奇遇 · '+s.gold.toLocaleString()+' 金币',title,
      '<div class="eventSeal">❖</div><p>'+desc+'</p><footer>'+choices.map((v,i)=>btn('choose/'+i,v,i?'':'brass',!i&&title==='神秘商人'&&s.gold<3000)).join('')+'</footer>','');
    tick();
  }
  function tick(){
    const counter=d.querySelector('#fTime');
    if(counter)counter.textContent=Math.max(0,Math.ceil((until-performance.now())/1000))+' 秒';
  }
  function hud(){
    const text='第 '+s.floor+' / 20 层 · '+(s.boss?'首领':names[Math.floor((s.floor-1)/5)]);
    h.innerHTML='<div><b>'+text+'</b><small></small></div>'+btn('bag','牌组 '+s.buffs.length)+btn('exit','离开');
    h.hidden=false;update(s);
  }
  function update(v){
    h.querySelector('small').textContent=(v.left!=null?'敌 '+v.left+'　':'')+v.seconds+'s　◆ '+s.bank+'　药 '+v.potions+(v.shield?'　盾 '+v.shield:'');
  }
  function act(action,index){send({type:'fate',action,index,id:s?.id,rev:s?.rev})}
  function choose(e){
    const button=e.target.closest('[data-f]');if(!button)return;
    const [a,n]=button.dataset.f.split('/');
    if(a==='menu')return menu();
    if(a==='intro')return intro();
    if(a==='close')return d.close();
    if(a==='old'){d.close();old();return}
    if(a==='wardrobe'){d.close();wardrobe('ring');return}
    if(a==='bag'){
      frame('bag','战斗仍在继续','本局牌组','<div class="collection">'+(s.buffs.map(([name,count,suit,tip])=>'<p><b>'+suit+' '+name+' ×'+count+'</b>　'+tip+'</p>').join('')||'通过第一层即可选牌。')+'</div>');return;
    }
    if(a==='exit'){
      frame('exit','战斗仍在继续','确定收工？','<p>保留已到账的 '+s.bank+' 枚印章，结束本局并清空临时能力。</p><footer>'+btn('quit','确定离开')+btn('close','继续挑战','brass')+'</footer>');return;
    }
    if(a==='roll'&&!button.dataset.confirm){button.textContent='确认支付 1000 金币';button.dataset.confirm=1;return}
    if(a==='choose'||a==='start'||a==='roll'||a==='quit')button.disabled=true;
    act(a,n==null?undefined:Number(n));
  }
  h.onclick=d.onclick=choose;
  d.oncancel=e=>{if(s&&['draft','event'].includes(s.phase))e.preventDefault()};
  function clear(){
    h.hidden=true;s=null;view='';d.close();fx?.clear();
  }
  return {menu,clear,get open(){return d.open},
    map(scene,inside){if(!inside)clear();else if(!fx)fx=visuals(scene,hero)},
    frame(t){if(d.open&&performance.now()>stop){tick();stop=performance.now()+150}if(s?.phase==='fight')fx?.frame(t)},
    on(v){
      if(v.type==='fateState'){
        s=v;until=performance.now()+s.seconds*1000;fx?.clear();h.hidden=true;
        if(s.phase==='draft')cards();
        else if(s.phase==='event')event();
        else{d.close();hud();fx?.companions(s.buffs);if(s.message)toast(s.message)}
      }else if(v.type==='fatePulse'){
        if(s?.id===v.id&&s.phase==='fight'){update(v);fx?.pulse(v)}
      }else if(v.type==='fateEnd'){
        clear();frame('end','本局结束　/　累计通关 '+v.wins+' 次',safe(v.reason),
          '<p>通过 '+v.clear+' 层　·　'+clock(v.ms)+'</p><h2>◆ '+v.bank+' 枚印章已入账</h2><footer>'+btn('wardrobe','查看奖励')+btn('intro','再来一局','brass')+'</footer>');
      }else if(v.type==='fateBoard'){
        frame('board','个人最佳　/　同层用时短者优先','魔境榜','<div class="collection">'+(v.rows.map((r,i)=>'<p>'+(i+1)+'　<b>'+safe(r.name)+'</b>　'+r.floor+' 层　'+clock(r.elapsed)+'</p>').join('')||'<p>还没有成绩，来试试第一层吧。</p>')+'</div>','menu');
      }else if(v.type==='fateNotice'){
        if(!d.open)toast(v.text);
        else{d.querySelector('output').textContent=v.text;const start=d.querySelector('[data-f=start]');if(start)start.disabled=false}
      }else return false;
      return true;
    }
  };
}
// Reuse a fixed number of meshes and sprites, including the companion silhouettes.
function visuals(scene,hero){
  const root=new T.Group();scene.add(root);
  const ring=new T.RingGeometry(.86,1,36);
  const zones=Array.from({length:10},()=>{
    const m=new T.Mesh(ring,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.9}));
    m.rotation.x=-Math.PI/2;root.add(m);return m;
  });
  const glyphs={shot:'✦',arc:'ϟ',birds:'🕊',bolt:'ϟ',hole:'◉',orbit:'🂡',twin:'🂡',clone:'♟',mirror:'♟',gun:'♜',fire:'♦',poison:'✳',blast:'✹',reflect:'↶'};
  const maps=new Map();
  function symbol(id){
    if(maps.has(id))return maps.get(id);
    const c=document.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d');g.font='72px serif';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=({fire:'#ff7348',poison:'#bcff45',bolt:'#ffe438',shot:'#fff5c2',hole:'#fb84ff'})[id]||'#b4eeff';
    g.shadowBlur=6;g.shadowColor='#9755ed';g.fillText(glyphs[id]||'✦',48,49);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;maps.set(id,map);return map;
  }
  const sprites=Array.from({length:27},()=>{const o=new T.Sprite(new T.SpriteMaterial({depthWrite:false}));root.add(o);return o});
  let allies=[];
  const clear=()=>{allies=[];root.visible=false;root.children.forEach(o=>o.visible=false)};
  clear();
  return {clear,companions(buffs){
    const types={'分身魔术':['clone'],'双生牌灵':['twin'],'镜像魔术':['mirror','mirror'],'魔法炮台':['gun'],'环绕飞牌':['orbit','orbit','orbit']};
    allies=buffs.flatMap(([name])=>types[name]||[]);
    allies.forEach((id,i)=>{const o=sprites[16+i];o.material.map=symbol(id);o.material.needsUpdate=true;o.visible=true;o.scale.setScalar(id==='orbit'?.93:1.4)});
  },pulse(m){
    root.visible=true;
    zones.forEach((o,i)=>{
      const z=m.zones[i];o.visible=!!z;if(!z)return;
      o.position.set(z[0],.16,z[1]);o.scale.setScalar(z[2]);o.material.color.set(z[3]==='poison'?0xabff4a:0xff604b);
    });
    m.fx.forEach(([id,x,z,u,v],i)=>{
      const o=sprites[i];o.userData={id,x,z,u,v,at:performance.now()};o.visible=true;
      o.material.map=symbol(id);o.material.needsUpdate=true;o.scale.setScalar(id==='bolt'?1.8:.8);
    });
  },frame(t){
    const p=hero.root.position;
    for(let i=0;i<16;i++){
      const o=sprites[i];if(!o.visible)continue;
      const {x,z,u,v,at,id}=o.userData,k=(performance.now()-at)/265;
      if(k>=1){o.visible=false;continue}
      o.position.set(x+(u-x)*k,1.4+(id==='bolt'?5*(1-k):Math.sin(k*Math.PI)*.55),z+(v-z)*k);
    }
    allies.forEach((id,i)=>{
      const a=t*(id==='orbit'?2:.7)+i*6.283/allies.length,r=id==='orbit'?2.7:1.55;
      sprites[16+i].position.set(p.x+Math.cos(a)*r,1.25+.25*Math.sin(a*3),p.z+Math.sin(a)*r);
    });
  }};
}
