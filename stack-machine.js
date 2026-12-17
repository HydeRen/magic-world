import * as THREE from 'three';

export const site={x:-5.3,z:47.8};
export function machine({outside,send,reset,toast,position,allowed,click}){
  const group=new THREE.Group();
  group.name='Magic Stack';
  group.position.set(site.x,.115,site.z);
  group.rotation.y=Math.PI-.13;
  group.scale.setScalar(1.45);
  outside.add(group);
  function part(w,h,d,y,z,color,map){
    const geometry=d?new THREE.BoxGeometry(w,h,d):new THREE.PlaneGeometry(w,h);
    const material=map?new THREE.MeshBasicMaterial({map}):new THREE.MeshStandardMaterial({color});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(0,y,z);
    group.add(mesh);
    return mesh;
  }
  function display(w,h){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace;
    return {tex,g:c.getContext('2d')};
  }
  part(1.34,.19,.72,.095,0,0x201d2e);
  part(1.29,.035,.67,.194,0,0xd7994c);
  const shell=part(1.24,1.79,.51,1.1,0,0x302f3c);
  const sign=display(640,112);
  const g=sign.g;
  g.fillStyle='#511723';g.fillRect(0,0,640,112);
  g.strokeStyle='#ffce77';g.lineWidth=5;g.strokeRect(5,5,630,102);
  g.fillStyle='#fff1c5';g.textAlign='center';g.shadowColor='#ffa842';g.shadowBlur=12;
  g.font='bold 66px Georgia,serif';g.fillText('♦ MAGIC STACK ♦',320,79,590);
  part(1.32,.25,.48,2.108,0,0x32192b);
  part(1.3,.227,0,2.108,.242,null,sign.tex);
  const lcd=display(256,256);
  part(.943,.943,0,1.287,.258,null,lcd.tex);
  const buttons=part(1,.196,0,.454,.26,null,buttonStrip());
  function buttonStrip(){
    const {tex,g}=display(500,98);
    g.fillStyle='#262531';g.fillRect(0,0,500,98);
    for(let i=0;i<4;i++){
      g.fillStyle=i?'#ffefdb':'#ff392b';
      g.beginPath();g.arc(46+136*i,49,46,0,Math.PI*2);g.fill();
    }
    return tex;
  }
  let asset=null,loading=false,last=-1,ui,opening=false,retryAt=0;
  async function load(){
    loading=true;
    try{
      const {GLTFLoader}=await import('/vendor/three/examples/jsm/loaders/GLTFLoader.js');
      asset=(await new GLTFLoader().loadAsync('/stack/cabinet.glb?v=21')).scene;
      asset.position.y=1.1;
      group.add(asset);
    }catch{retryAt=performance.now()+30000}
    finally{loading=false}
  }
  function attract(i){
    const c=lcd.g;
    c.fillStyle='#063f50';c.fillRect(0,0,256,256);
    c.strokeStyle='#ffcb76';c.lineWidth=4;c.strokeRect(4,4,248,248);
    for(const j of [-1,1,0]){
      c.save();c.translate(128+60*j,111+12*Math.abs(j));c.rotate(j*.26);
      c.fillStyle='#fff6df';c.beginPath();c.roundRect(-47,-65,94,130,9);c.fill();
      c.strokeStyle='#c19971';c.lineWidth=2;c.stroke();
      c.fillStyle=(j||i%2)?'#d23942':'#20273a';c.font='bold 72px Georgia';c.textAlign='center';
      c.fillText(j?'♦':['♠','♥','♣','♦'][i%4],j*14,24);c.restore();
    }
    c.fillStyle='#ffe1a1';c.textAlign='center';c.font='bold 30px sans-serif';c.fillText('牌序游戏机',128,229);
    lcd.tex.needsUpdate=true;
  }
  attract(0);
  function distance(){const p=position();return Math.hypot(p.x-site.x,p.z-site.z)}
  function frame(t){
    const d=distance();
    if((opening||ui?.open)&&(!allowed()||d>4.3))close();
    group.visible=d<66;
    if(!group.visible)return;
    if(!asset&&!loading&&d<18&&performance.now()>=retryAt)load();
    if(asset){
      asset.visible=d<22;
      shell.visible=buttons.visible=!asset.visible;
    }
    const step=Math.floor(t*.95);
    if(d<24&&step!==last){last=step;attract(step)}
  }
  let focusAt=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const preview=new THREE.PerspectiveCamera();
  const center=new THREE.Vector3(site.x,1.76,site.z);
  const front=new THREE.Vector3(Math.sin(group.rotation.y),0,Math.cos(group.rotation.y));
  function view(camera,hero){
    if(!opening&&!ui?.open)return camera;
    const progress=Math.min(1,(performance.now()-focusAt)/380);
    const u=reduced?1:progress*progress*(3-2*progress);
    preview.copy(camera,false);
    const q=camera.quaternion;
    const distance=Math.max(3.55,2.25/camera.aspect);
    preview.position.copy(center).addScaledVector(front,distance);
    preview.position.y+=.28;
    preview.lookAt(center);
    preview.position.lerp(camera.position,1-u);
    preview.quaternion.slerp(q,1-u);
    if(u>.35)hero.visible=false;
    return preview;
  }
  async function open(){
    if(opening||ui?.open||distance()>3.7||!allowed())return;
    opening=true;focusAt=performance.now();
    reset();
    try{
      const [{consoleUI}]=await Promise.all([import('/stack-ui.js?v=21'),
        new Promise(resolve=>setTimeout(resolve,reduced?0:400))]);
      if(!opening||!allowed()||distance()>3.7)return;
      ui??=consoleUI({send,reset,click});
      ui.show();
    }catch(e){console.error(e);toast('游戏机加载失败，请重试')}
    finally{opening=false}
  }
  function close(){opening=false;ui?.close()}
  // A modal covers the island. Let the LCD animate independently of WebGL.
  let renderedAt=0;
  function renderWorld(now){
    if(ui?.open&&now-renderedAt<220)return false;
    renderedAt=now;return true;
  }
  return {frame,open,close,distance,view,renderWorld,get blocked(){return opening||!!ui?.open},
    on(m){if(m.type!=='stack')return false;ui?.receive(m);return true}};
}
