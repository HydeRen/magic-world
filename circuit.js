import * as T from 'three';
const $=id=>document.getElementById(id);
const fleet=[['audi','奥迪 TTS','#6edfff'],['bmw','宝马 320','#f5ead3'],['wagon','旅行车','#ff7667'],['ambulance','救护车','#f0f6ff']];
const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(Math.floor(ms%1000)).padStart(3,'0');
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
const step=2*Math.PI*116/12;
function silhouette(kind,color){
  const top={audi:'M9 35L19 29L33 27Q60 -2 92 27L117 32L123 44H7Z',bmw:'M6 32L28 28L44 13H79L100 28L119 32L123 44H6Z',wagon:'M6 15H77L99 27L120 33L122 44H6Z',ambulance:'M7 6H79V17H97L111 32L122 34V44H7Z'}[kind];
  return `<svg viewBox="0 0 130 58" aria-hidden="true"><path fill="${color}" d="${top}"/>
  <path fill="#17344a" d="${kind==='ambulance'?'M83 21H95L104 31H83Z':'M41 27L51 18H65V27ZM69 18H76L88 27H69Z'}"/>
  ${kind==='ambulance'?'<path fill="#ed535f" d="M32 10h7v7h7v7h-7v7h-7v-7h-7v-7h7zM9 33h70v4H9z"/>':''}
  <g fill="#101729" stroke="#bacedc" stroke-width="3"><circle cx="29" cy="43" r="10"/><circle cx="97" cy="43" r="10"/></g></svg>`;
}
// Reuse the island mesh, roadside signs and real ring road. Only the
// static, solid-colour parts of these copies are batched, once per page.
function buildCourse(backdrop,batchScenery){
  const course=new T.Scene(),road=backdrop.outer.clone();
  road.add(...backdrop.props);
  batchScenery(road,new Set());
  const sky=backdrop.stars.clone();
  sky.scale.setScalar(.45);
  course.background=new T.Color(0x302153);
  course.fog=new T.Fog(0x433263,45,140);
  const sun=new T.DirectionalLight(0xffe7cb,2.05);
  sun.position.set(-24,38,18);
  course.add(sky,road,backdrop.island.clone(),sun,
    new T.HemisphereLight(0xfff0d8,0xa88bb0,1.5),new T.AmbientLight(0x8f7bd8,.32));
  // Fixed transforms, no shadow-map pass or changing point-light variants.
  road.updateMatrixWorld(true);
  road.traverse(o=>{o.matrixAutoUpdate=false;});
  road.matrixWorldAutoUpdate=false;
  return course;
}
export function circuit({outside,backdrop,batchScenery,player,marshal,label,makeCar,makeAmbulance,send,sfx,glowTex,warm,toggle,toast,resetKeys,position}){
  let state=null,received=0,lastInput=0,pass=0,flash=0,quitAt=0,guide=false,slot=null,selection='audi',tab='garage',scores,notice='';
  const dialog=$('raceBox'),cars=new Map(),visible=[],gates=[];
  let course=null,offset=0;
  const group=new T.Group();outside.add(group);group.userData.raceDynamic=true;
  // Reuse one effect across all 36 checkpoints instead of allocating,
  // uploading, then disposing a geometry and a GPU program at each gate.
  const points=new T.BufferGeometry(),vel=new Float32Array(24*3);
  const pos=new T.BufferAttribute(new Float32Array(vel.length),3).setUsage(T.DynamicDrawUsage);
  points.setAttribute('position',pos);
  const trail=new T.Points(points,new T.PointsMaterial({map:glowTex,size:.23,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  trail.visible=false;trail.frustumCulled=false;
  let age=0;
  function sparks(color){
    age=0;trail.visible=true;trail.material.color.setHex(color);
    trail.position.copy(player.root.position);trail.position.y+=1;
    for(let i=0;i<vel.length;i+=3){
      const a=Math.random()*Math.PI*2,speed=1+Math.random()*3;
      vel[i]=Math.cos(a)*speed;vel[i+1]=Math.random()*4;vel[i+2]=Math.sin(a)*speed;
    }
  }
  const box=new T.BoxGeometry(1,1,1);
  function piece(parent,x,y,z,w,h,d,c,opacity=1){
    const o=new T.Mesh(box,new T.MeshBasicMaterial({color:c,transparent:opacity<1,opacity,depthWrite:opacity===1}));
    o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o;
  }
  const stand=new T.Group();group.add(stand);stand.position.set(0,0,108);
  for(const s of [-1,1]){
    piece(stand,s*2.1,1.55,0,.11,3.1,.11,0xe7bc6d);
    piece(stand,s*2.1,2.65,0,1.15,.8,.09,0x16172c);
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)if(!((i+j)%2))piece(stand,s*2.1+(i-1.5)*.28,2.65+(j-1)*.26,0,.28,.26,.12,0xffefce);
  }
  // Readable trackside records use a single texture, refreshed only near the paddock.
  const panel=document.createElement('canvas');panel.width=640;panel.height=340;
  const ctx=panel.getContext('2d'),map=new T.CanvasTexture(panel);
  map.colorSpace=T.SRGBColorSpace;
  const records=new T.Mesh(new T.PlaneGeometry(5.7,3.03),new T.MeshBasicMaterial({map}));
  records.position.set(5.95,2.55,-.05);records.rotation.y=Math.PI+.21;stand.add(records);
  for(const x of [4.2,7.6])piece(stand,x,1,0,.16,2,.16,0xc9984f);
  let nextBoard=0;
  function paintBoard(){
    ctx.fillStyle='#111d33';ctx.fillRect(0,0,640,340);
    ctx.strokeStyle='#edc177';ctx.lineWidth=9;ctx.strokeRect(5,5,630,330);
    ctx.textAlign='center';ctx.fillStyle='#ffdb88';ctx.font='bold 42px system-ui';
    ctx.fillText('环 岛 赛  ·  纪 录 榜',320,64);
    ctx.font='bold 32px system-ui';
    ['单圈','三圈','胜场'].forEach((text,i)=>{
      const best=scores?.[i]?.[0],y=144+i*75;
      ctx.fillStyle='#293e58';ctx.fillRect(25,y-44,590,61);
      ctx.fillStyle='#f9d99c';ctx.fillText(text,86,y);
      ctx.fillStyle='#f9fbff';ctx.fillText(best?.name||'虚位以待',282,y,242);
      ctx.fillStyle='#8ce5cf';ctx.fillText(best?(i===2?best.value+' 胜':time(best.value)):'—',508,y);
    });
    map.needsUpdate=true;
  }
  paintBoard();
  const start=new T.Group();start.position.set(0,.08,116);group.add(start);
  for(let i=0;i<12;i++)for(let j=0;j<2;j++)piece(start,j*.65-.325,0,(i-5.5)*.66,.65,.02,.66,(i+j)%2?0x19203c:0xfff4da);
  for(const color of [0xffcf51,0x65ceff]){
    const g=new T.Group();group.add(g);gates.push(g);g.visible=false;
    for(const x of [-4,4]){
      piece(g,x,2.55,0,.18,5.1,.24,color);
      piece(g,x,2.55,0,.6,5.2,.55,color,.27);
      piece(g,x,.4,0,.52,.8,.54,0x253047);
    }
    piece(g,0,5,0,8.3,.28,.3,color);
    piece(g,0,2.6,0,8,4.9,.04,color,.11);
    piece(g,0,.14,0,8,.08,.8,color,.88);
    const tag=label(color===0xffcf51?'▼  通过':'下一道');
    tag.position.y=5.9;tag.scale.set(5,1.25,1);g.add(tag);
  }
  const packet=(action,extra={})=>send({type:'race',action,race:state?.race,...extra});
  const grid=$('raceCars');
  for(const [id,name,tint] of fleet){
    const b=document.createElement('button');
    b.innerHTML=silhouette(id,tint)+name;b.dataset.car=id;
    b.onclick=()=>{selection=id;notice='';render();};grid.append(b);
  }
  function button(title,fn,primary=false){
    const b=document.createElement('button');b.textContent=title;b.onclick=fn;
    if(primary)b.className='raceMain';$('raceActions').append(b);
  }
  function render(){
    const garage=tab==='garage';
    $('raceGarage').hidden=!garage;$('raceScores').hidden=garage;
    for(const b of dialog.querySelectorAll('[data-rpage]'))b.setAttribute('aria-pressed',String(tab===b.dataset.rpage));
    if(!garage){
      const index=['lap','total','wins'].indexOf(tab);
      const rows=scores?.[index]||[],list=$('raceScores');
      list.textContent=!scores?'正在读取榜单…':rows.length?'':'还没有纪录，来跑第一场吧。';
      rows.forEach((row,i)=>{
        const el=document.createElement('div');
        for(const value of [i+1,row.name,index===2?row.value+' 胜':time(row.value)]){
          const item=document.createElement('span');item.textContent=value;el.append(item);
        }
        list.append(el);
      });
      return;
    }
    const slots=slot?.slots||[],mine=slots.find(v=>v.mine);
    $('raceWallet').textContent=slot?'余额 '+slot.gold.toLocaleString()+' 金币':'';
    for(const b of grid.children){
      b.setAttribute('aria-pressed',String(b.dataset.car===(mine?.kind||selection)));b.disabled=!!mine;
    }
    const line=$('raceSlots');line.replaceChildren();
    for(let i=0;i<2;i++){
      const v=slots[i],box=document.createElement('div');
      box.textContent=v?(v.mine?'你':v.name)+' · '+fleet.find(f=>f[0]===v.kind)[1]+(v.ready?' ✓ 已准备':''):'0'+(i+1)+'　空位';
      if(v?.ready)box.className='ready';line.append(box);
    }
    $('raceActions').replaceChildren();
    const act=action=>()=>packet(action,{kind:selection});
    let hint='';
    if(!slot)hint='正在连接发车区…';
    else if(!slot.near){
      hint='沿喷泉南侧的路走到环岛公路，找举旗的赛车管理员。';
      button('标记起点 · 步行前往',()=>{guide=true;dialog.close();},true);
    }else if(!mine){
      button('免费练习',act('practice'));
      if(slots.length<2)button((slots.length?'加入':'创建')+'双人赛',act(slots.length?'join':'create'),true);
      else hint='双人赛已满，等他们发车后就能再开一场。';
    }else{
      button('离开等候区',()=>dialog.close());
      if(slots.length===2)button(mine.ready?'取消准备':'准备 · 1,000 金币',()=>packet('ready',{ready:!mine.ready}),true);
      else hint='等另一位车手到起点加入，2 分钟内有效。';
    }
    $('raceNote').textContent=notice||hint;
  }
  function open(page='garage'){
    if(state)return;
    resetKeys();position();notice='';slot=null;tab=page;
    if(!dialog.open)dialog.showModal();
    render();packet('view');packet('board');
  }
  for(const b of dialog.querySelectorAll('[data-rpage]'))b.onclick=()=>{tab=b.dataset.rpage;render();if(tab!=='garage')packet('board');};
  $('closeRace').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(!state){resetKeys();packet('leave');}};
  $('btnRace').onclick=$('raceNear').onclick=()=>open();
  $('raceGuide').onclick=()=>guide=false;
  $('raceRanking').onclick=()=>{$('boardDialog').close();open('lap');};
  $('raceReset').onclick=()=>packet('reset');
  $('raceQuit').onclick=()=>{
    if(performance.now()<quitAt)packet('quit');
    else{quitAt=performance.now()+3000;$('raceQuit').textContent=state?.riders.length===2?'确认认输':'确认退出';}
  };
  $('raceReturn').onclick=()=>$('raceFinish').close();
  $('raceAgain').onclick=()=>{$('raceFinish').close();open('lap');};
  for(let i=0;i<12;i++)$('racePips').append(document.createElement('i'));
  function gate(g,i){
    const a=i*Math.PI/6;g.position.set(116*Math.sin(a),0,116*Math.cos(a));g.rotation.y=a+Math.PI/2;
  }
  function end(result){
    if(!state)return;
    sfx.stopEngine?.();
    state=null;trail.visible=false;outside.add(group);toggle(false,result);resetKeys();
    for(const v of visible)v.car.visible=false;
    visible.length=0;
    for(const g of gates)g.visible=false;
    for(const id of ['raceHud','raceButtons','raceCount','raceArrow'])$(id).hidden=true;
    if(!result)return;
    const d=$('raceFinish');
    $('raceStatus').textContent=result.duel?(result.draw?'平局 · 报名费已退':result.win?'赢得比赛！':'比赛结束'):(result.total?'练习完成':'练习结束');
    $('raceSummary').textContent=[result.reason+' · 通过 '+result.passed+' / 36 道光门',
      result.duel?(result.net>0?'奖金 2,000 · 净赚 1,000 金币':result.net<0?'净支出 1,000 金币':'退回 1,000 金币'):'免费练习',
      result.best?'最快单圈　'+time(result.best):'',result.total?'三圈用时　'+time(result.total):''].filter(Boolean).join('\n');
    if(!d.open)d.showModal();
    if(result.win)sfx.play('coin');
  }
  function receive(m){
    if(m.type==='raceError'){notice=m.text;if(dialog.open)render();else toast(m.text);return;}
    if(m.type==='raceLobby'){slot=m;notice='';render();return;}
    if(m.type==='raceBoard'){scores=m.lists;paintBoard();if(dialog.open)render();return;}
    if(m.type==='raceEnd'){end(m);return;}
    if(m.type!=='raceFrame')return;
    const me=m.riders[m.me],old=state?.riders[m.me];
    received=performance.now();
    if(!state||m.race!==state.race){
      if(state)end();
      const first=!course;
      course??=buildCourse(backdrop,batchScenery);
      course.add(group);stand.visible=false;start.visible=true;marshal.root.visible=false;
      offset=m.at-received;
      state=m;pass=-1;guide=false;quitAt=0;lastInput=0;$('raceQuit').textContent='退出';
      for(const el of document.querySelectorAll('dialog[open]'))el.close();
      toggle(true,me);resetKeys();
      for(const id of ['raceHud','raceButtons','raceArrow'])$(id).hidden=false;
      for(const g of gates)g.visible=true;
      for(const [i,d] of m.riders.entries()){
        const key=d.kind+i;
        let v=cars.get(key);
        if(!v){
          v=d.kind==='ambulance'?makeAmbulance():makeCar(d.kind);
          const shade=new T.Mesh(new T.CircleGeometry(1,16),
            new T.MeshBasicMaterial({color:0x180f2e,transparent:true,opacity:.36,depthWrite:false}));
          shade.rotation.x=-Math.PI/2;shade.scale.set(1.55,2.9,1);shade.position.y=.115;
          v.car.add(shade);
          const tag=label(i===0?'01':'02');tag.scale.set(2,.55,1);tag.position.y=3.5;
          v.car.add(tag);v.tag=tag;
          group.add(v.car);cars.set(key,v);
        }
        v.car.visible=true;v.tag.visible=i!==m.me;
        v.car.position.set(d.x,0,d.z);v.car.rotation.y=d.rot;visible.push(v);
      }
      if(first){course.add(trail);warm(course);}
    }
    // Estimate the server clock from the least delayed packets. A late
    // packet should not pull both the camera and timer backwards.
    offset=Math.max(offset-.12,m.at-received);
    state=m;
    if(old&&me.bump&&me.bump!==old.bump){sparks(0xff985e);sfx.play('hurt',.65);}
    if(pass>=0&&pass<me.passed){sparks(0xffda69);sfx.play('coin',.75);flash=received+450;}
    if(pass!==me.passed){
      pass=me.passed;
      gate(gates[0],pass+1);gate(gates[1],pass+2);
      $('raceLap').textContent='第 '+(1+Math.floor(pass/12))+' / 3 圈';
      $('raceGate').textContent='光门 '+(pass%12)+' / 12';
      Array.from($('racePips').children).forEach((el,i)=>el.className=i<pass%12?'lit':i===pass%12?'next':'');
    }
    const other=m.riders[1-m.me];
    $('racePlace').textContent=other?(me.s>=other.s?'第 1 名':'第 2 名'):'免费练习';
    $('raceGap').textContent=other?(other.off?'对手断线 '+Math.ceil((other.off-m.at)/1000)+'s':
      m.gap!=null?'过门 '+(m.gap>0?'慢 ':m.gap<0?'快 ':'')+(Math.abs(m.gap)/1000).toFixed(2)+' 秒':
      Math.abs(me.s-other.s)<.2?'并驾齐驱':(me.s>other.s?'领先 ':'落后 ')+Math.round(Math.abs(me.s-other.s))+' 米'):
      me.lap?'最佳 '+time(me.lap):'练习不扣费';
    $('raceSpeed').textContent=Math.round(Math.abs(me.speed)*3.6)+' km/h';
  }
  function tick(dt,gas,steer,brake){
    const now=performance.now(),m=state,d=m.riders[m.me];
    if(now-lastInput>=65){
      lastInput=now;packet('drive',{gas,steer,brake});
      if(now-received>2000)sfx.stopEngine?.();
      else sfx.engine?.(d.speed,brake||m.at<m.start||d.freeze>m.at?0:gas);
    }
    // Bridge short delivery gaps on the circular road, with a hard cap
    // on extrapolation. Scoring, impacts and respawns stay server-owned.
    const lag=Math.min(300,Math.max(0,now+offset-m.at)),at=m.at+lag;
    for(const [i,r] of m.riders.entries()){
      const v=visible[i],o=v.car;
      const advance=r.off||r.freeze>m.at?0:r.speed*lag/1000;
      const radius=Math.hypot(r.x,r.z),angle=Math.atan2(r.x,r.z);
      const turn=r.rot-angle-Math.PI/2;
      const arc=advance*Math.cos(turn)/radius;
      const lane=Math.max(113.35,Math.min(118.65,radius-advance*Math.sin(turn)));
      const x=Math.sin(angle+arc)*lane,z=Math.cos(angle+arc)*lane;
      const t=r.freeze>m.at||Math.hypot(o.position.x-x,o.position.z-z)>6?1:1-Math.exp(-dt*19);
      o.position.x+=(x-o.position.x)*t;o.position.z+=(z-o.position.z)*t;
      o.rotation.y+=delta(r.rot+arc-o.rotation.y)*t;
      o.visible=i===m.me||(!r.off&&at>r.ghost);
      for(const w of v.wheels)w.rotation.x+=r.speed*dt/(v.wheelRadius||.56);
      if(i===m.me){
        player.root.position.copy(o.position);player.root.rotation.y=o.rotation.y;
      }
    }
    if(trail.visible){
      age+=dt;
      for(let i=0;i<vel.length;i+=3){
        pos.setXYZ(i/3,vel[i]*age,vel[i+1]*age-2*age*age,vel[i+2]*age);
      }
      pos.needsUpdate=true;
      trail.material.opacity=Math.max(0,1-age/.55);
      trail.visible=age<.55;
    }
    const left=Math.ceil((Math.max(m.start,d.freeze)-at)/1000);
    const caption=now-received>2000?'等待连接':left>0?(d.freeze?'复位 '+left:String(left)):at<m.start+750?'GO!':
      flash>now?(pass%12===0?'完成第 '+pass/12+' 圈':'✓'):'';
    if($('raceCount').textContent!==caption){
      $('raceCount').textContent=caption;
      if(caption==='GO!'||Number(caption)>0)sfx.play('coin',.6,caption==='GO!'?1.4:.78);
    }
    $('raceCount').hidden=!caption;
    $('raceReset').disabled=left>0;
    if(quitAt&&now>=quitAt){quitAt=0;$('raceQuit').textContent='退出';}
    $('raceClock').textContent=time(Math.max(0,at-m.start));
    const door=gates[0].position;
    $('raceArrow').firstElementChild.style.transform='rotate('+delta(d.rot-Math.atan2(door.x-d.x,door.z-d.z))+'rad)';
    $('raceArrow').lastElementChild.textContent=Math.ceil((1+pass)*step-d.s)+' m';
  }
  function nearby(canEnter,yaw){
    const p=player.root.position,d=Math.hypot(p.x,p.z-108);
    $('raceNear').hidden=!canEnter||d>6.6;
    $('raceGuide').hidden=!canEnter||!guide||d<=6.6;
    if(!$('raceGuide').hidden){
      const a=delta(yaw+Math.PI-Math.atan2(-p.x,108-p.z));
      const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
      $('raceGuide').textContent=arrows[(8+Math.round(a*4/Math.PI))%8]+'  赛车起点 '+Math.round(d)+' m  ×';
    }
    stand.visible=marshal.root.visible=!state&&d<85;
    start.visible=d<85;
    if(canEnter&&d<28&&performance.now()>nextBoard){nextBoard=performance.now()+20000;packet('board');}
  }
  return {receive,tick,nearby,get scene(){return course;},get active(){return !!state;},get modal(){return dialog.open||$('raceFinish').open;},clear:()=>end()};
}
