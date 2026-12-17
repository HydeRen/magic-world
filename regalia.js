import * as T from 'three';
const tau=Math.PI*2, textures=new Map(), flat=new T.PlaneGeometry(1,1);
const suits='♠♥♣♦', colors=['#e7d5ff','#ff797f','#73f3ef','#ffbf57'];
const trails={deck:'🂡',rose:'❧',star:'✦',bolt:'ϟ',coin:'●',rainbow:'▬'};
const titles={archmage:'✧ 幻术宗师 ✧',destiny:'命运掌控者',miracle:'✦ 奇迹魔术师 ✦',new:'魔术新星',clear:'秘境挑战者',master:'大魔术师',legend:'♠ 传奇魔术师 ♠',cards:'♠♥ 牌灵收藏家 ♣♦',rich:'◉ 岛上首富 ◉',fast:'极速传说',hand:'ϟ 神之手 ϟ',cash:'钞能力者'};
const hues={archmage:'#ffe4a5',new:'#89ffb6',clear:'#70d4ff',master:'#dc9bff',legend:'#ffcf64',rich:'#ffd646',fast:'#ff7154',hand:'#ffe381'};
function paint(key,size,fn,ratio=1){
  if(textures.has(key))return textures.get(key);
  const c=document.createElement('canvas');c.width=size;c.height=size/ratio;
  const g=c.getContext('2d');g.translate(size/2,c.height/2);g.scale(size/2,size/2);
  g.textAlign='center';g.textBaseline='middle';fn(g);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;textures.set(key,tex);return tex;
}
function fill(g,c,r,x=0,y=0){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
function line(g,r,w,c){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,tau);g.stroke()}
function stamp(g,s,size,x=0,y=0,c='white'){
  g.fillStyle=c;g.font='bold '+(size*100)+'px system-ui, sans-serif';g.save();g.scale(.01,.01);
  g.fillText(s,x*100,y*100);g.restore();
}
function medallion(id){
  return paint('ring-'+id,512,g=>{
    const c={aurora:'#99fff2',wheel:'#f8bd65',sigil:'#ce95ff',poker:'#f8d8ff',cosmos:'#80bbff',fire:'#ff872f',angel:'#fff3bd',royal:'#ffd357',stage:'#b69aff'}[id];
    const wash=g.createRadialGradient(0,0,.1,0,0,1);
    wash.addColorStop(0,c+'06');wash.addColorStop(.8,c+'55');wash.addColorStop(1,c+'00');
    fill(g,wash,1);g.shadowBlur=9;g.shadowColor=c;
    line(g,.92,.014,c);line(g,.87,.006,c);line(g,.62,.009,c);
    if(id==='fire'||id==='angel'||id==='cosmos'){
      for(let i=0;i<32;i++){g.rotate(tau/32);stamp(g,id==='fire'?'♦':id==='angel'?'❧':'✦',i%2?.12:.21,0,-.77,i%2?'#fff9dc':c)}
    }else{
      for(let i=0;i<8;i++){
        g.rotate(tau/8);g.strokeStyle=c;g.lineWidth=.009;g.strokeRect(-.43,-.43,.86,.86);
        stamp(g,i%2?'✦':suits[i/2],.18,0,-.746,id==='poker'&&!(i%2)?colors[i/2]:c);
      }
    }
    if(id==='wheel'){for(let i=0;i<12;i++){g.rotate(tau/12);stamp(g,i%2?'✦':'◆',.12,0,-.45,colors[i%4])}}
    if(id==='royal'||id==='stage'){line(g,.985,.008,c);line(g,.52,.01,c)}
    for(let i=0;i<80;i++){g.rotate(tau/80);fill(g,c,i%5?.005:.012,0,-.895)}
  });
}
function disc(parent,tex,size,y){
  const m=new T.Mesh(flat,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  m.scale.setScalar(size);m.rotation.x=-Math.PI/2;m.position.y=y;parent.add(m);return m;
}
function sprite(parent,map,s){
  const o=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  o.scale.setScalar(s);parent.add(o);return o;
}
function glyph(id){
  return paint('glyph'+id,96,g=>{
    if(id==='coin'){fill(g,'#f3931a',.88);line(g,.72,.1,'#ffe396');stamp(g,'$',1.01,0,0,'#fff3a9')}
    else if(id==='deck'){g.fillStyle='#fff9eb';g.fillRect(-.58,-.87,1.16,1.74);stamp(g,'♠',.9,0,0,'#33192f')}
    else if(id==='rose'){g.fillStyle='#ff759e';g.beginPath();g.ellipse(0,0,.39,.77,.65,0,tau);g.fill()}
    else if(id==='rainbow'){for(let i=0;i<6;i++){g.fillStyle='hsl('+i*50+' 100% 70%)';g.fillRect(-1,-.6+.2*i,2,.21)}}
    else{g.shadowBlur=9;g.shadowColor='white';stamp(g,trails[id]||id,1.48)}
  });
}
function titleTex(id){
  return paint('name'+id,512,g=>{
    const text=titles[id];g.scale(.01,.01);
    g.font='900 16px system-ui, sans-serif';
    let c=hues[id];
    if(!c){
      c=g.createLinearGradient(-66,0,66,0);['#ff90b9','#ffe46c','#84ffe9','#a7c5ff','#ffa8f4'].forEach((s,i)=>c.addColorStop(i/4,s));
    }
    g.lineJoin='round';g.strokeStyle='#170b27';g.lineWidth=3.7;g.strokeText(text,0,0,190);
    g.fillStyle=c;g.fillText(text,0,0,190);
  },6);
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const accents={heart:'♥',star:'✦',moon:'☾',lightning:'ϟ',blue:'❄',red:'♦',white:'✧',mind:'✧',card:'✧'};
const tmp=new T.Vector3();
export function dropStyle(w){
  const f=w?.regalia;if(!f)return;
  for(const o of f.parts){o.removeFromParent();o.material.dispose()}
  w.regalia=null;
}
export function styleActor(w,world,t,d,moving,hidden=false,mirror=false){
  const state=w.glory||{},title=state.title,ring=state.ring,plus=state.plus,trail=state.trail;
  const fx=w.effectKey||'white',staff=w.aura?.parent;
  const near=d<=10,mid=d<=25;
  let f=w.regalia;
  if(!w.root.visible||hidden||d>40||(!title&&!ring&&!plus&&!trail)){
    if(f)dropStyle(w);return;
  }
  const key=[title,ring,trail,plus,fx,near,mid].join('/');
  if(f?.key!==key||f.staff!==staff){
    dropStyle(w);
    f=w.regalia={key,parts:[],staff,drift:[],dust:[],ribbon:[],last:new T.Vector3(),spark:[],next:0};
    const add=o=>(f.parts.push(o),o);
    if(titles[title]){
      const o=f.title=add(sprite(w.root,titleTex(title),4));o.scale.y=4/6;
      o.position.y=mirror?3.73:w.isLocal?3.46:3.99;
      if(['hand','legend','cash','rich','fast'].includes(title)&&mid&&!reduced)f.glint=add(sprite(w.root,glyph('✦'),.23));
    }
    if(ring&&mid){
      f.pad=add(disc(w.root,medallion(ring),3.88,.09));
      if((ring==='royal'||ring==='wheel')&&near)f.inner=add(disc(w.root,medallion('sigil'),2.51,.11));
      if(near&&!reduced)for(let i=0;i<4;i++){
        const sym={fire:'♦',angel:'❧',royal:'deck',poker:suits[i],cosmos:'✦',sigil:'✧'}[ring];
        const o=add(sprite(w.root,glyph(sym),.28));
        o.material.color.set(({fire:'#ff7439',cosmos:'#a4caff',poker:colors[i],royal:'#ffe881',angel:'#fff8ce'})[ring]||'#ebbfff');f.drift.push(o);
      }
    }
    if(plus&&mid&&staff){
      const col=globalThis.MagicCombat.effects[fx]?.color||'#fff6d8';
      const glow=paint('mist',96,g=>{const a=g.createRadialGradient(0,0,0,0,0,1);a.addColorStop(0,'#fff');a.addColorStop(.38,'#ffffff66');a.addColorStop(1,'#fff0');fill(g,a,1)});
      const o=f.glow=add(sprite(staff,glow,.65+plus*.16));
      o.position.copy(w.aura.position);o.material.color.set(col);o.material.blending=T.AdditiveBlending;
      if(near&&plus>=2)for(let i=0;i<(plus>=5?4:3);i++){
        const a=add(sprite(staff,glyph(plus===5?accents[fx]:'✦'),plus===5?.245:.115));
        a.material.color.set(col);f.dust.push(a);
      }
      if(near&&plus>=4&&!reduced)for(let i=0;i<4;i++){
        const a=add(sprite(world,glow,.28));a.material.color.set(col);a.visible=false;f.spark.push(a);
      }
    }
    if(trail&&near&&!reduced)for(let i=0;i<7;i++){
      const o=add(sprite(world,glyph(trail==='prism'?'deck':trail),trail==='rainbow'?.88:.44));o.visible=false;
      if(trail==='prism')o.material.color.setHSL(i/7,.84,.68);
      if(trail==='star')o.material.color.set('#ffe059');
      if(trail==='bolt')o.material.color.set('#69ecff');
      f.ribbon.push(o);
    }
  }
  if(reduced)t=0;
  if(f.title)f.title.visible=!w.zz?.visible;
  if(f.glint){f.glint.visible=f.title.visible;f.glint.position.set((t*.6%1-.5)*2.4,f.title.position.y+.14,0);f.glint.material.opacity=Math.sin(t*.6%1*Math.PI)}
  if(f.pad)f.pad.rotation.z=t*.36;
  if(f.inner)f.inner.rotation.z=-t*.54;
  f.drift.forEach((o,i)=>{
    const a=t*.65+i*tau/4;
    o.position.set(Math.cos(a)*1.46,.43+.23*Math.sin(t*2+i*3),Math.sin(a)*1.46);
    if(ring==='angel'||ring==='fire')o.position.y=.16+.88*((i*.25+t*.7)%1)*(ring==='fire'?1:-1)+(ring==='angel'?.88:0);
  });
  f.dust.forEach((o,i)=>{
    const a=t*2.4+i*tau/f.dust.length;
    o.position.set(Math.cos(a)*.38,w.aura.position.y+Math.sin(a*1.5)*.29,Math.sin(a)*.38);
    if(plus===2)o.material.opacity=.58+.42*Math.sin(a);
  });
  if(f.spark.length&&t>=(f.sparkAt||0)){
    f.glow.getWorldPosition(tmp);
    if(f.last.distanceToSquared(tmp)>.001){
      const o=f.spark.shift();f.spark.push(o);o.position.copy(tmp);o.birth=t;f.last.copy(tmp);
    }
    f.sparkAt=t+.032;
  }
  for(const o of f.spark){o.visible=t-o.birth<.18;if(o.visible)o.material.opacity=1-(t-o.birth)/.18}
  if(f.ribbon.length&&(moving||mirror)&&t>=f.next){
    const o=f.ribbon.shift();f.ribbon.push(o);o.birth=t;o.position.copy(w.root.position);
    o.position.y+=.32;o.material.rotation=trail==='rainbow'?0:t*3;
    f.next=t+.102;
  }
  for(const o of f.ribbon){
    const u=(t-o.birth)/.78;o.visible=u<1;if(!o.visible)continue;
    if(mirror){o.position.x=-u*1.86;o.position.z=.95}
    o.position.y=w.root.position.y+.32+u*.58;
    o.material.opacity=1-u;
  }
}
export function makeStage(scene){
  const root=new T.Group();root.name='Encore';scene.add(root);
  const sky=paint('night',1024,g=>{
    const bg=g.createLinearGradient(0,-1,0,1);bg.addColorStop(0,'#0b0820');bg.addColorStop(.5,'#362268');bg.addColorStop(1,'#0f102d');
    g.fillStyle=bg;g.fillRect(-1,-1,2,2);
    for(let i=0;i<1650;i++)fill(g,i%4?'#d2cdff':'#ffebad',Math.random()*.003,Math.random()*2-1,Math.random()*2-1);
  });
  root.add(new T.Mesh(new T.SphereGeometry(55,32,22),new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false})));
  const base=new T.Mesh(new T.CylinderGeometry(13.55,13,1,80),new T.MeshStandardMaterial({color:0x28204b,roughness:.62}));
  base.position.y=-.51;root.add(base);
  disc(root,medallion('stage'),26.34,.018);
  for(let i=0;i<4;i++){
    const pole=new T.Group();pole.position.set(Math.sin(i*tau/4)*13,0,-Math.cos(i*tau/4)*13);root.add(pole);
    for(const [y,r,h,c] of [[.2,.99,.4,0xc3975c],[2.3,.57,4,0x554285],[4.36,.88,.3,0xffdb89],[4.64,.66,.23,0x977aec]]){
      const o=new T.Mesh(new T.CylinderGeometry(r,r*1.06,h,8),new T.MeshStandardMaterial({color:c}));o.position.y=y;pole.add(o);
    }
    const s=sprite(pole,glyph(suits[i]),2.5);s.position.y=5.95;s.material.color.set(colors[i]);
  }
  root.add(new T.HemisphereLight(0xffeeff,0xb198ef,1.35));
  return root;
}

// Small pooled-in-flight icons use the same motif and colour as the held wand.
export function enhanceBolt(pr,scene,dt,k){
  if(reduced)return;
  if(!pr.icons){
    pr.icons=Array.from({length:4},()=>{
      const o=sprite(scene,glyph(accents[pr.fx]||'✦'),.34);
      o.material.color.setHex(pr.trailColor);return o;
    });
    pr.cleanup=()=>{for(const o of pr.icons){o.removeFromParent();o.material.dispose()}};
  }
  pr.icons.forEach((o,i)=>{
    const f=Math.max(0,k-(i+1)*.055);
    o.position.lerpVectors(pr.origin,pr.end,f);
    o.position.y+=.19*Math.sin(f*Math.PI)+(pr.fx==='lightning'?(i%2-.5)*.42:0);
    o.material.opacity=1-i*.16;o.scale.setScalar(.43-i*.052);
  });
  if(k<1)return;
  if(pr.fx!=='heart'&&pr.fx!=='star'){pr.cleanup();return}
  const at=performance.now();
  function fan(){
    const u=(performance.now()-at)/350;
    if(u>=1){pr.cleanup();return}
    pr.icons.forEach((o,i)=>{
      const a=i*tau/4+.5;
      o.position.copy(pr.end);o.position.x+=Math.cos(a)*u;o.position.y+=Math.sin(a)*u;
      o.position.z+=Math.cos(a)*u*.7;o.material.opacity=1-u;
    });
    requestAnimationFrame(fan);
  }
  fan();
}
