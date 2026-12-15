import * as T from 'three';

const plate=new T.PlaneGeometry(.78,1.1);
const inks={S:'#251d41',H:'#cf204e',C:'#103d35',D:'#d44724'};
const colors={S:0xb190ff,H:0xff77ad,C:0x60ffc4,D:0xffc45a};
const symbols={S:'♠',H:'♥',C:'♣',D:'♦'};
const cache=new Map();
function texture(key){
  if(cache.has(key))return cache.get(key);
  const c=document.createElement('canvas'),g=c.getContext('2d');
  c.width=256;c.height=360;
  const back=key==='back',s=key[0],rank=key.slice(1),sym=symbols[s];
  const rule=(x,r,color,w)=>{
    g.beginPath();g.roundRect(x,x,256-2*x,360-2*x,r);
    g.strokeStyle=color;g.lineWidth=w;g.stroke();
  };
  function print(str,x,y,size,color){
    g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';
    g.font='bold '+size+'px Georgia,serif';g.fillText(str,x,y);
  }
  if(key.endsWith('*'))print(sym,128,180,218,'white');
  else{
    g.beginPath();g.roundRect(2,2,252,356,20);g.clip();
    g.fillStyle='#fff9e9';g.fillRect(0,0,256,360);
    rule(6,16,'#d8b574',6);
    if(back){
      g.fillStyle='#9c1833';g.fillRect(14,14,228,332);
      for(let x=28;x<250;x+=25)for(let y=30;y<335;y+=25)print('✧',x,y,21,'#e49077');
      rule(22,3,'#f7ce89',4);
      g.fillStyle='#70132e';g.beginPath();g.arc(128,180,65,0,7);g.fill();g.stroke();
      print('✦',128,182,108,'#fff2bc');
    }else{
      for(let j=0;j<2;j++){
        print(rank,44,48,rank==='10'?48:63,inks[s]);print(sym,44,101,47,inks[s]);
        g.translate(256,360);g.rotate(Math.PI);
      }
      const n=Number(rank);
      if(!n){
        if(rank!=='A'){print('♛',128,116,63,'#b38b3b');print(rank,128,191,116,inks[s]);}
        print(sym,128,rank==='A'?184:265,rank==='A'?186:58,inks[s]);
      }else{
        const pair=n>=4?Math.min(4,n>>1):0;
        for(let i=0;i<pair;i++)for(const x of [85,171])print(sym,x,77+i*206/(pair-1),60,inks[s]);
        const ys={2:[100,260],3:[80,180,280],5:[180],7:[130],9:[180],10:[112,248]};
        for(const y of ys[n]||[])print(sym,128,y,n<4?87:55,inks[s]);
      }
    }
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  cache.set(key,tex);return tex;
}
export function cardView(id,scene,glow){
  const root=new T.Group(),face=new T.Group(),s=id[0],color=colors[s];
  const rank=globalThis.MagicCombat.petRanks.indexOf(id.slice(1));
  const trail=[],stars=[];
  root.add(face);scene.add(root);
  for(const key of [id,'back']){
    const mesh=new T.Mesh(plate,new T.MeshBasicMaterial({map:texture(key),alphaTest:.35,toneMapped:false}));
    mesh.rotation.y=key==='back'?Math.PI:0;
    face.add(mesh);
  }
  function sprite(map,scale,opacity,parent){
    const sp=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,opacity,depthWrite:false}));
    sp.scale.setScalar(scale);parent.add(sp);return sp;
  }
  if(rank>=5){
    const halo=sprite(glow,rank===12?2.65:2,rank>=9?.82:.5,root);
    halo.position.z=-.07;
  }
  if(rank>=9){
    const edge=new T.Mesh(plate,new T.MeshBasicMaterial({map:texture(id),color,alphaTest:.5,side:T.DoubleSide}));
    edge.scale.set(1.08,1.06,1);
    edge.renderOrder=-1;
    edge.material.depthWrite=false;face.add(edge);
    for(let i=0;i<5;i++)trail.push(sprite(glow,.43-i*.045,.65-i*.1,scene));
  }
  if(rank===12)for(let i=0;i<4;i++)stars.push(sprite(texture(s+'*'),.26,.96,root));
  const home=new T.Vector3(),from=new T.Vector3(),dest=new T.Vector3(),last=new T.Vector3();
  let flight,started=false;
  function launch(event){
    from.copy(root.position);flight={...event,start:performance.now()};
  }
  function update(t,dt,camera,tg,phase,bow,less,positionOf){
    const now=performance.now(),a=t*2.6+phase,fx=Math.sin(tg.rot),fz=Math.cos(tg.rot);
    const drift=less?0:Math.sin(a*.7)*.12;
    home.set(tg.x-fz*(1.35+drift)-fx*.44,tg.y+2.46+(less?0:Math.sin(a)*.17),tg.z+fx*(1.35+drift)-fz*.44);
    if(!started||root.position.distanceTo(home)>26){
      root.position.copy(home);for(const dot of trail)dot.position.copy(home);started=true;flight=null;
    }
    const flip=less?0:Math.min(1,((t+phase)%8)/1.34)*Math.PI*2;
    let roll=.12*Math.sin(a),tilt=bow?.67:drift,spin=flip;
    if(flight){
      const u=(now-flight.start)/flight.ms;
      if(u<1){
        const target=positionOf(flight.targetId);
        dest.set(target?.x??flight.x,(target?.y??0)+1.13,target?.z??flight.z);
        const k=Math.max(0,(u-.19)/.81);
        root.position.lerpVectors(from,dest,k*k);
        root.position.y+=Math.sin(u*Math.PI)*.74;
        roll=less?0:-Math.min(1,u*5)*.66+k*Math.PI*2;
        spin=0;tilt=k*.35;
      }else{
        if(!flight.back){from.copy(root.position);flight.back=true;}
        const k=Math.min(1,(now-flight.start-flight.ms)/310);
        root.position.lerpVectors(from,home,1-(1-k)**2);
        root.position.y+=Math.sin(k*Math.PI)*.42;
        if(k===1)flight=null;
      }
    }else root.position.lerp(home,1-Math.exp(-dt*9));
    root.quaternion.copy(camera.quaternion);
    face.rotation.set(tilt,spin+drift,roll);
    stars.forEach((sp,i)=>{
      const b=i*Math.PI/2+a*.6;
      sp.position.set(Math.cos(b)*.67,Math.sin(b)*.79,.03);
    });
    last.copy(root.position);
    for(const dot of trail){
      dot.visible=!less&&(!!flight||tg.moving);
      dot.position.lerp(last,1-Math.exp(-dt*25));last.copy(dot.position);
    }
  }
  function dispose(){
    scene.remove(root,...trail);
    root.traverse(o=>o.material?.dispose());trail.forEach(o=>o.material.dispose());
  }
  return {launch,update,dispose};
}
