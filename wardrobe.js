// Shared art for world avatars, the fitting mirror and equipped items.
import * as T from 'three';
const R=globalThis.MagicCombat;
const slots={hat:'帽子',robe:'衣服',wand:'武器'};
const numbers=['','I','II','III','IV'];
const shapes=new Map(), parts=new Map();
export function emblem(key){
  if(shapes.has(key))return shapes.get(key);
  const s=new T.Shape();
  if(key==='heart'){
    s.moveTo(0,-.45);
    s.bezierCurveTo(-1,.25,-.31,.68,0,.25);
    s.bezierCurveTo(.31,.68,1,.25,0,-.45);
  }else if(key==='moon'){
    s.moveTo(.26,.48);s.bezierCurveTo(-.61,.55,-.61,-.55,.26,-.48);
    s.bezierCurveTo(-.16,-.2,-.16,.2,.26,.48);
  }else if(key==='lightning'){
    s.moveTo(.06,.57);
    for(const [x,y] of [[-.36,-.09],[-.04,-.09],[-.21,-.57],[.37,.12],[.06,.12],[.31,.57]])s.lineTo(x,y);
  }else if(key==='star'){
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,r=i%2?.24:.55;
      s[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
    }
  }else{
    s.moveTo(0,.5);s.lineTo(.31,0);s.lineTo(0,-.5);s.lineTo(-.31,0);
  }
  s.closePath();shapes.set(key,s);return s;
}
// Each rigid part is baked once with vertex colours. Joints remain independent.
const velvet=0x201a37, ink=0x19172d, cream=0xfff2d9, amber=0xffca67;
const surfaces=new Map();
function surface(key,paint,w=512,h=256){
  if(surfaces.has(key))return surfaces.get(key);
  const c=document.createElement('canvas');c.width=w;c.height=h;
  paint(c.getContext('2d'));
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;
  surfaces.set(key,tex);return tex;
}
function portrait(female){
  return surface('portrait'+female,c=>{
    c.fillStyle='#ffd1a2';c.fillRect(0,0,512,256);
    const oval=(x,y,a,b,color)=>{
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill();
    };
    function arc(x,y,m,n,u,v,thick,col){
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(m,n,u,v);
      c.lineWidth=thick;c.strokeStyle=col;c.lineCap='round';c.stroke();
    }
    for(const s of [-1,1]){
      const x=256+s*33;
      const blush=c.createRadialGradient(x+s*12,154,1,x+s*12,154,21);
      blush.addColorStop(0,'#fc7465ab');blush.addColorStop(1,'#ff938100');
      oval(x+s*12,154,22,13,blush);
      arc(x-11,111-3*s,x,105,x+11,111+3*s,4,'#522d28');
      oval(x,135,12.8,17,'#fff6e6');
      oval(x,134,10.8,16,'#292038');
      oval(x,141,8.2,7.4,female?'#a45e63':'#96604c');
      oval(x,133,7,11,'#19152b');
      oval(x-4,127,4.7,5.4,'#ffffff');oval(x+4,141,2.1,2.1,'#fff8de');
      arc(x-12,127,x,114,x+12,127,3.7,'#271730');
      if(female)arc(x+9*s,124,x+15*s,125,x+17*s,120,3,'#321d31');
    }
    arc(246,160,256,170,266,160,3.4,'#9c4644');
    oval(256,148,3,1.7,'#ec8f74');
  });
}
function tint(color,factor){return new T.Color(color).multiplyScalar(factor);}
function kit(){
  const meshes=[];
  function mesh(geo,c,x,y,z){
    const m=new T.Object3D();m.geo=geo;m.tint=new T.Color(c);m.position.set(x,y,z);meshes.push(m);return m;
  }
  function ball(c,x,y,z,w,h,d){
    const m=mesh(new T.SphereGeometry(1,10,7),c,x,y,z);m.scale.set(w,h,d);return m;
  }
  function band(c,y,a,b,h,x=0,z=0,n=16){return mesh(new T.CylinderGeometry(a,b,h,n),c,x,y,z);}
  function gem(c,x,y,z,w,h=w,d=w){
    const m=mesh(new T.OctahedronGeometry(1),c,x,y,z);m.scale.set(w,h,d);return m;
  }
  function line(c,r,...points){
    return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),Math.max(6,points.length*2),r,5,false),c,0,0,0);
  }
  function relief(shape,c,x,y,z,size=1,depth=.036,bevel=.012){
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:7});
    geo.translate(0,0,-depth/2);
    const m=mesh(geo,c,x,y,z);m.scale.setScalar(size);return m;
  }
  function polygon(c,z,pts,thickness=.025){
    return relief(new T.Shape(pts.map(([a,b])=>new T.Vector2(a,b))),c,0,0,z,1,thickness,.006);
  }
  function finish(mat){
    const pos=[],normal=[],colors=[],index=[];
    for(const m of meshes){
      m.updateMatrix();
      const g=m.geo.applyMatrix4(m.matrix),off=pos.length/3;
      const {position:p,normal:n}=g.attributes;
      for(let i=0;i<p.count;i++){
        pos.push(p.getX(i),p.getY(i),p.getZ(i));normal.push(n.getX(i),n.getY(i),n.getZ(i));
        colors.push(m.tint.r,m.tint.g,m.tint.b);
      }
      if(g.index)for(const i of g.index.array)index.push(off+i);
      else for(let i=0;i<p.count;i++)index.push(off+i);
      g.dispose();
    }
    const g=new T.BufferGeometry();
    for(const [attr,arr] of [['position',pos],['normal',normal],['color',colors]])g.setAttribute(attr,new T.Float32BufferAttribute(arr,3));
    g.setIndex(index);
    return new T.Mesh(g,mat||new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.52,metalness:.065}));
  }
  return {mesh,ball,gem,band,line,polygon,relief,finish};
}
function cached(key,build){
  if(!parts.has(key)){
    const m=build();m.traverse(p=>{p.userData.sharedPart=true;});parts.set(key,m);
  }
  return parts.get(key).clone();
}
function headpiece(female,id){
  const group=new T.Group(),k=kit();
  const face=new T.Mesh(new T.SphereGeometry(1,28,20,-Math.PI/2),
    new T.MeshStandardMaterial({map:portrait(female),roughness:.82,emissive:0x49241b,emissiveIntensity:.5}));
  face.position.set(0,1.77,.033);face.scale.set(.462,.434,.429);group.add(face);
  const hair=({stage:0x382040,card:0x502535,mentalist:0x1c2748,escape:0x432921})[id]||0x402033;
  const lighter=tint(hair,1.65);
  // A swept fringe sits against the forehead, leaving the eyes unobstructed.
  k.ball(hair,0,1.825,-.079,.501,.449,.463);
  for(const s of [-1,1]){
    k.ball(0xffbf92,s*.455,1.705,.033,.084,.127,.084);
    k.ball(0xe99075,s*.491,1.699,.093,.037,.065,.021);
    k.ball(hair,s*.416,1.878,.162,.083,.215,.116).rotation.z=-s*.18;
    k.gem(amber,s*.497,1.595,.098,.036,female?.088:.045,.041);
    if(female){
      k.ball(hair,s*.402,1.48,-.146,.16,.45,.209).rotation.z=s*.17;
      k.ball(lighter,s*.418,1.592,.152,.056,.304,.076).rotation.z=s*.143;
      k.ball(amber,s*.46,1.388,.19,.06,.035,.047);
      k.ball(lighter,s*.418,1.444,-.14,.12,.36,.15).rotation.z=s*.19;
    }
  }
  for(let j=-3;j<=3;j++){
    const a=j*.39;
    const m=k.ball(j%2?hair:lighter,Math.sin(a)*.35,1.733,-.09-Math.cos(a)*.292,.168,.228+(j%2)*.027,.126);
    m.rotation.set(-.16,-a,.22);
  }
  k.ball(lighter,-.147,2.018,.328,.307,.119,.117).rotation.z=.39;
  k.ball(hair,-.026,2.063,.361,.205,.094,.087).rotation.z=.49;
  k.ball(hair,.251,1.996,.303,.196,.123,.102).rotation.z=-.57;
  k.ball(tint(hair,2.3),-.227,2.023,.416,.118,.016,.015).rotation.z=.44;
  group.add(k.finish());return group;
}
function foot(){
  const k=kit();
  k.band(ink,.405,.147,.125,.52,0,-.102,12);
  k.ball(0x241b30,0,.147,-.034,.17,.157,.246);
  k.ball(0x443049,0,.151,.067,.162,.121,.16);
  k.ball(ink,0,.072,-.017,.176,.066,.268);
  k.band(0x654351,.265,.162,.149,.107,0,-.087,14);
  k.band(amber,.302,.166,.162,.032,0,-.087,14);
  k.gem(amber,0,.267,.084,.055,.052,.02);
  return k.finish();
}
function sleeve(cloth,gold,side){
  const k=kit();
  k.ball(cloth,0,-.19,0,.149,.305,.153);
  k.band(cloth,-.28,.126,.157,.312);
  k.band(gold,-.405,.158,.156,.041);
  k.band(cream,-.465,.129,.146,.081);
  k.ball(cream,0,-.577,.043,.128,.142,.137);
  k.ball(0xffefd7,-side*.091,-.562,.128,.062,.081,.075);
  k.gem(gold,0,-.325,.15,.037,.055,.022);
  return k.finish();
}
// A draped mantle, cut away at the front and longer at the back.
function coat(id,cloth,gold,stone,set,female){
  const k=kit(),dark=tint(cloth,.36),light=tint(cloth,1.48),wide=female?.066:0;
  const length=({card:.91,escape:1.02,mentalist:1.18,stage:1.24})[id]||1.15;
  const fold=(a,t)=>{
    const c=Math.cos(a),f=(1-c)*.5;
    const r=.404+(.24+wide)*t+.026*Math.cos(10*a)*t+.023*t*t;
    return [Math.sin(a)*r,1.418-t*(length-.28*(1-f)+.047*Math.cos(6*a)),r*c*.88-.066-.081*t];
  };
  function drape(start,end,mat){
    const pts=[],idx=[],n=54;
    for(let i=0;i<=n;i++){
      const a=1.02+(2*Math.PI-2.04)*i/n;
      for(const t of [start,end])pts.push(...fold(a,t));
      const b=i*2;if(i)idx.push(b-2,b-1,b,b,b-1,b+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);g.computeVertexNormals();
    k.mesh(g,mat,0,0,0);
  }
  drape(0,.88,cloth);drape(.88,.904,gold);drape(.904,.95,dark);drape(.95,.988,gold);drape(.988,1,dark);
  k.band(dark,.685,.329,.445,.458).scale.z=.81;
  k.band(cloth,1.125,.405,.326,.532).scale.z=.82;
  k.band(ink,.876,.354,.37,.112).scale.z=.932;
  k.band(gold,.918,.359,.362,.023).scale.z=.87;
  k.polygon(cream,.337,[[-.2,1.403],[.2,1.403],[0,1.016]]);
  for(const s of [-1,1]){
    k.ball(light,s*.377,1.326,.012,.198,.123,.216);
    k.band(gold,1.291,.202,.197,.04,s*.38,.021).scale.z=1.13;
    k.polygon(light,.351,[[.068*s,1.035],[s*.18,1.397],[s*.332,1.324],[s*.225,1.268],[s*.28,1.219]]);
    k.line(gold,.013,[.035*s,1.034,.366],[s*.135,1.242,.381],[s*.201,1.409,.354]);
    k.line(gold,.018,fold(s*1.02,0),fold(s*1.02,.55),fold(s*1.02,.98));
    k.polygon(cloth,.315,[[.031*s,.86],[.335*s,.819],[.427*s,.395],[s*.083,.531]]);
    k.line(gold,.012,[s*.033,.856,.346],[s*.078,.535,.346],[s*.421,.398,.345]);
    k.ball(id==='stage'?0xcc2347:dark,s*.121,1.295,.415,.124,.084,.055).rotation.z=s*.16;
    k.gem(gold,s*.146,.721,.35,.026,.032,.023);
    k.line(gold,.017,[s*.435,1.369,-.14],[s*.258,1.277,-.417],[0,1.221,-.474]);
  }
  k.gem(gold,0,1.301,.446,.068,.08,.048);
  k.gem(stone,0,1.301,.486,.042,.048,.031);
  for(const y of [1.115,1.01])k.ball(gold,0,y,.351,.029,.029,.025);
  k.gem(gold,0,.862,.354,.095,.076,.032);
  k.gem(stone,0,.862,.385,.055,.042,.02);
  if(!set&&id==='card'){
    for(let i=-1;i<=1;i++){
      const m=k.mesh(new T.BoxGeometry(.114,.171,.019),cream,-.256+i*.052,.996,.331+(i+1)*.012);
      m.rotation.z=-i*.37;
    }
    k.gem(0xb10f38,-.195,.993,.38,.031,.048,.012);
  }else if(!set&&id==='escape'){
    for(let i=0;i<6;i++){
      k.mesh(new T.TorusGeometry(.047,.011,5,10),gold,-.343+i*.068,.764-.09*Math.sin(i*.626),.359).rotation.y=i%2?.74:0;
    }
  }else if(id==='mentalist'){
    k.gem(stone,0,1.205,.445,.046,.099,.05);
  }
  const rear=.552+wide*.48;
  const crest=k.relief(emblem(set),gold,0,.906,-rear-.067,.432,.036,.018);
  crest.rotation.set(.31,Math.PI,0);
  for(const s of [-1,1]){
    k.line(gold,.013,[s*.293,1.021,-rear+.044],[s*.267,.829,-rear-.027],[0,.569,-rear-.158]);
    k.gem(gold,s*.283,1.04,-rear+.025,.038,.071,.027);
    k.gem(stone,s*.39,.675,-rear-.001,.043,.085,.035);
  }
  return k.finish();
}
function millinery(style,cloth,gold,stone,set){
  const k=kit(),dark=tint(cloth,.38),light=tint(cloth,1.6);
  const top=['heart','wide','lightning','silk','short'].includes(style);
  const r=style==='wide'||style==='moon'?.673:.595;
  const h=({heart:.446,silk:.57,short:.322,wide:.451,lightning:.414,moon:.687,star:.71,spire:.788,cone:.665})[style]||.45;
  k.band(dark,2.079,r,r-.03,.058);
  k.band(gold,2.108,r+.008,r+.005,.025);
  k.band(cloth,2.137,r-.075,r,.04);
  if(top){
    const width=style==='lightning'?.372:.465;
    k.band(cloth,2.127+h/2,width,.409,h);
    k.band(gold,2.109+h,width+.006,width+.006,.023);
    k.band(light,2.135+h,width+.014,width+.018,.03);
    k.band(cloth,2.15+h,width-.04,width-.04,.014);
  }else{
    const dir=style==='moon'?1:-1;
    const bend=style==='spire'?.06:style==='cone'?.11:.222;
    const cone=new T.CylinderGeometry(.022,.45,h,24,8);
    const p=cone.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=(p.getY(i)+h/2)/h;
      p.setX(i,p.getX(i)+dir*bend*t*t*t);
    }
    cone.computeVertexNormals();
    k.mesh(cone,cloth,0,2.135+h/2,0);
    k.gem(gold,dir*bend,2.137+h,0,.059,.093,.059);
    if(set){
      k.gem(stone,dir*bend*1.16,2.174+h,0,.04,.075,.04);
      for(const s of [-1,1])k.gem(gold,s*.128,2.48,.184,.033,.058,.024);
    }
  }
  const ribbon=set?dark:0x972143;
  k.band(ribbon,2.219,top?.435:.395,.45,.148);
  k.band(gold,2.288,top?.439:.384,top?.439:.395,.019);
  for(const s of [-1,1]){
    k.ball(ribbon,s*.118,2.171,-.453,.15,.082,.077).rotation.z=s*.28;
    k.gem(gold,s*.217,2.192,-.469,.028,.054,.028);
  }
  k.gem(gold,0,2.173,-.514,.061,.078,.053);
  k.gem(stone,0,2.176,-.55,.033,.045,.03);
  // Plume and enamel pin.
  for(let i=0;i<2;i++){
    const feather=k.ball(i?stone:cream,-.42-i*.067,2.402-i*.068,.167,.072,.262-i*.051,.036);
    feather.rotation.z=.54+i*.31;
  }
  k.line(gold,.011,[-.324,2.208,.256],[-.453,2.401,.211],[-.547,2.618,.183]);
  k.relief(emblem(set),gold,0,2.254,.449,.28,.071,.026);
  k.relief(emblem(set),stone,0,2.254,.473,.218,.063,.022);
  return k.finish();
}
function halo(color){
  const map=surface('glow',c=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#fff');grad.addColorStop(.4,'rgba(255,255,255,.46)');grad.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=grad;c.fillRect(0,0,128,128);
  },128,128);
  const sp=new T.Sprite(new T.SpriteMaterial({map,color,opacity:.57,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  sp.scale.setScalar(1.15);return sp;
}
function sceptre(key,cloth,gold,stone){
  const shaft=kit(),light=kit(),node=new T.Group();
  const dark=tint(cloth,.31), tip=1.227;
  const arc=(x,y,r,start,len,metal=gold,size=.025)=>{
    const g=new T.TorusGeometry(r,size,7,32,len);g.rotateZ(start);shaft.mesh(g,metal,x,y,0);
  };
  function badge(shape,x,y,size,edge=gold){
    shaft.relief(emblem(shape),edge,x,y,0,size,.14,.025);
    for(const s of [-1,1])light.relief(emblem(shape),stone,x,y,s*size*.103,size*.806,.065,.028);
  }
  const rim=(y,r,h,c=gold)=>shaft.band(c,y,r,r,h,0,0,12);
  shaft.band(key==='white'?0x80422a:cloth,.02,.062,.04,1.607,0,0,12);
  rim(-.019,.069,.39,dark);
  for(const y of [-.753,-.256,.19,.694,.789])rim(y,.078,.045);
  shaft.gem(gold,0,-.783,0,.079,.107,.079);
  shaft.gem(stone,0,-.837,0,.051,.066,.051);
  for(const s of [-1,1])shaft.line(gold,.011,[s*.047,-.679,.007],[s*.057,-.329,.006],[s*.058,.604,.026]);
  shaft.band(gold,.849,.139,.065,.114,0,0,10);
  shaft.gem(stone,0,.879,.115,.046,.068,.032);
  if(key==='white'){
    shaft.band(0x9a5536,.922,.168,.083,.124);
    rim(.966,.176,.043);
    light.ball(0xfff5dc,0,1.121,0,.196,.202,.196);
    light.ball(0xffffff,-.058,1.193,.164,.046,.033,.025);
  }else if(key==='blue'||key==='red'){
    const ruby=key==='red';
    for(const s of [-1,1]){
      shaft.line(gold,.038,[0,.856,0],[s*.201,1.023,0],[s*(ruby?.29:.232),ruby?1.32:1.169,0]);
      shaft.gem(gold,s*(ruby?.29:.232),ruby?1.32:1.169,0,.048,.101,.044);
    }
    light.band(stone,1.189,ruby?.213:.138,.188,.287,0,0,6);
    light.band(stone,1.418,.001,ruby?.213:.138,.17,0,0,6);
    light.band(stone,.992,.188,.014,.107,0,0,6);
    if(ruby)arc(0,1.215,.328,.43,Math.PI-.86,gold,.021);
  }else if(key==='heart'){
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const x=.235-i*.03,y=1.183-i*.065;
        shaft.polygon(i===1?0xffc7b6:cream,-.021,[[s*x,y],[s*(x+.2),y+.132-i*.025],[s*(x+.15),y+.015-i*.023],[s*x,y-.055]]);
      }
    }
    badge(key,0,tip,.596);
    light.ball(0xffecf2,-.118,1.359,.101,.047,.026,.012).rotation.z=.41;
    light.gem(0xffe6a5,0,1.634,0,.056,.111,.05);
  }else if(key==='star'){
    arc(0,tip,.305,0,Math.PI*2,gold,.015);
    badge(key,0,tip,.655,0xc37821);
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5;
      light.gem(0xfff3aa,.404*Math.sin(a),tip+.404*Math.cos(a),0,.038,.077,.04).rotation.z=-a;
    }
    for(const s of [-1,1])light.gem(0xfffbda,0,tip,.103*s,.057,.103,.032);
  }else if(key==='moon'){
    badge(key,-.016,tip,.765);
    const star=light.relief(emblem('star'),0xffe7a5,.099,tip+.01,0,.266,.18,.039);
    star.rotation.z=-.25;
    arc(-.013,tip,.419,1.97,2.38,0xf5d889,.014);
    for(const s of [-1,1])light.gem(cream,-.177,tip+s*.389,0,.035,.066,.035);
    light.gem(0xfff2bf,.309,tip+.18,0,.038,.087,.035);
  }else{
    badge('lightning',0,tip,.739,0x178eb2);
    for(const s of [-1,1]){
      const x=s*.261;
      shaft.polygon(gold,-.047,[[x,.939],[x+s*.129,1.209],[x+s*.045,1.173],[x+s*.065,1.445],[x-s*.094,1.089],[x,1.099]]);
      light.gem(0xd5ffff,x+s*.075,1.482,0,.044,.094,.033);
    }
  }
  const metal=shaft.finish(),glint=light.finish(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  // Cut coloured facets into the blue and ruby stones. Keep them readable at night.
  if(key==='red'||key==='blue'){
    const geo=glint.geometry.toNonIndexed();
    glint.geometry.dispose();glint.geometry=geo;
    geo.computeVertexNormals();
    const {color,normal}=geo.attributes;
    const high=new T.Color(0xfff7e1);
    for(let i=0;i<color.count;i++){
      const base=new T.Color(stone);
      const shine=normal.getY(i)*.6-normal.getX(i)*.6;
      base.multiplyScalar(.82+.4*shine).lerp(high,Math.max(0,shine*.38));
      color.setXYZ(i,base.r,base.g,base.b);
    }
  }
  const glow=halo(stone);glow.position.y=key==='white'?1.13:tip;
  node.add(metal,glint,glow);return node;
}
const sk = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .84, ...o });

// ---------- Q 版娃娃（doll）造型：原创粉彩大头小身娃娃，复用 performer 骨架 ----------
const DOLL = { hair: 0xf6d2b8, hairLight: 0xffe8d8, hairDark: 0xe3b497, pink: 0xf6a6b8, pinkDark: 0xe07f98, cream: 0xfff3e6, skin: 0xffe3cc, black: 0x1f1824 };

function dollFaceTexture() {
  return surface('dollFace', c => {
    c.fillStyle = '#ffe3cc'; c.fillRect(0, 0, 512, 256);
    const oval = (x, y, a, b, color) => {
      c.fillStyle = color; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, Math.PI * 2); c.fill();
    };
    for (const s of [-1, 1]) {
      const x = 256 + s * 112;
      const blush = c.createRadialGradient(x, 168, 1, x, 168, 34);
      blush.addColorStop(0, 'rgba(255,140,150,.55)'); blush.addColorStop(1, 'rgba(255,140,150,0)');
      oval(x, 168, 36, 22, blush);
      const ex = 256 + s * 60;
      oval(ex, 130, 38, 50, '#211927');
      oval(ex + s * 2, 138, 27, 36, '#33253d');
      oval(ex - 13, 112, 13, 17, '#ffffff');
      oval(ex + 12, 148, 6, 7, '#fff8de');
      c.strokeStyle = '#24171f'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ex - 26, 76); c.quadraticCurveTo(ex, 66, ex + 26, 78); c.stroke();
    }
    oval(256, 164, 4, 3, '#e79a82');
    c.strokeStyle = '#8a4a42'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(238, 186); c.quadraticCurveTo(247, 197, 256, 186); c.quadraticCurveTo(265, 197, 274, 186); c.stroke();
  });
}

function buildDollHead() {
  const g = new T.Group();
  const face = new T.Mesh(new T.SphereGeometry(1, 28, 20, -Math.PI / 2), new T.MeshStandardMaterial({ map: dollFaceTexture(), roughness: .86 }));
  face.position.set(0, 1.34, .02); face.scale.set(.50, .47, .46); face.castShadow = true; g.add(face);

  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0) => {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz; m.castShadow = true; g.add(m); return m;
  };
  const hairMat = sk(DOLL.hair), lightMat = sk(DOLL.hairLight), darkMat = sk(DOLL.hairDark), pinkMat = sk(DOLL.pink), pinkDark = sk(DOLL.pinkDark), whiteMat = sk(DOLL.cream), blackMat = sk(DOLL.black, { roughness: .6 });
  const ball = new T.SphereGeometry(1, 12, 10);

  // 后发与头顶发量
  add(ball, hairMat, 0, 1.38, -.13, .57, .54, .50);
  // 齐刘海 + 碎发
  for (let j = -2; j <= 2; j++) {
    const x = j * .165;
    add(ball, j % 2 ? lightMat : hairMat, x, 1.67 - Math.abs(j) * .025, .335 - Math.abs(j) * .03, .16, .23, .125, -j * .08);
  }
  for (const s of [-1, 1]) {
    // 侧发与长双马尾
    add(ball, hairMat, s * .40, 1.50, .25, .125, .25, .14, s * .18);
    add(ball, hairMat, s * .50, 1.22, -.02, .145, .34, .18, s * .05);
    add(ball, darkMat, s * .48, .80, -.05, .13, .40, .16, s * .04);
    add(ball, hairMat, s * .43, .44, -.02, .09, .15, .11);
    add(ball, lightMat, s * .49, 1.34, .10, .05, .22, .05, s * .2);
    // 双侧粉蝴蝶结
    add(ball, pinkMat, s * .44, 1.34, .17, .105, .062, .052, s * .45);
    add(ball, pinkMat, s * .44, 1.34, .17, .105, .062, .052, -s * .45);
    add(ball, pinkDark, s * .44, 1.34, .20, .045, .045, .04);
  }
  // 头顶小猫发夹
  const clip = new T.Group(); clip.position.set(.30, 1.66, .30); clip.rotation.set(-.12, .12, -.12); g.add(clip);
  const cadd = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; clip.add(m); return m; };
  cadd(ball, whiteMat, 0, 0, 0, .11, .095, .055);
  cadd(new T.ConeGeometry(.045, .075, 4), whiteMat, -.07, .085, 0);
  cadd(new T.ConeGeometry(.045, .075, 4), whiteMat, .07, .085, 0);
  cadd(ball, blackMat, -.04, .005, .05, .014, .018, .012);
  cadd(ball, blackMat, .04, .005, .05, .014, .018, .012);
  cadd(ball, pinkMat, 0, -.02, .055, .016, .012, .01);
  cadd(ball, pinkMat, -.095, .07, .03, .045, .028, .02);
  cadd(ball, pinkDark, -.095, .07, .045, .02, .02, .02);
  return g;
}

function dollStripeTexture() {
  return surface('dollStripes', c => {
    const cols = ['#fff3e6', '#f6a6b8'];
    for (let i = 0; i < 8; i++) { c.fillStyle = cols[i % 2]; c.fillRect(0, i * 32, 512, 32); }
  });
}

function buildDollSweater() {
  const g = new T.Group();
  const main = new T.Mesh(new T.SphereGeometry(1, 20, 16), new T.MeshStandardMaterial({ map: dollStripeTexture(), roughness: .9 }));
  main.name = 'dollSweater'; main.position.set(0, .82, 0); main.scale.set(.27, .28, .225); main.castShadow = true; g.add(main);
  const collar = new T.Mesh(new T.TorusGeometry(.15, .032, 8, 20), sk(DOLL.cream)); collar.rotation.x = Math.PI / 2; collar.position.set(0, 1.07, 0); collar.castShadow = true; g.add(collar);
  const hem = new T.Mesh(new T.TorusGeometry(.225, .028, 8, 20), sk(DOLL.cream)); hem.rotation.x = Math.PI / 2; hem.position.set(0, .57, 0); hem.castShadow = true; g.add(hem);
  return g;
}

function buildDollCat() {
  const g = new T.Group(); g.position.set(0, .83, .205);
  const black = sk(DOLL.black, { roughness: .65 }), white = sk(0xffffff), pink = sk(0xffb7c6);
  const ball = new T.SphereGeometry(1, 12, 10);
  const head = new T.Mesh(ball, black); head.scale.set(.125, .095, .052); head.castShadow = true; g.add(head);
  for (const s of [-1, 1]) {
    const ear = new T.Mesh(new T.ConeGeometry(.05, .085, 4), black); ear.position.set(s * .082, .085, -.005); ear.rotation.z = -s * .22; g.add(ear);
    const eye = new T.Mesh(ball, white); eye.position.set(s * .046, .012, .05); eye.scale.set(.021, .026, .012); g.add(eye);
    const cheek = new T.Mesh(ball, pink); cheek.position.set(s * .082, -.028, .048); cheek.scale.set(.025, .016, .01); g.add(cheek);
  }
  const nose = new T.Mesh(ball, pink); nose.position.set(0, -.022, .054); nose.scale.set(.018, .012, .01); g.add(nose);
  return g;
}

function buildDollSkirt() {
  const g = new T.Group();
  const skirt = new T.Mesh(new T.CylinderGeometry(.20, .40, .30, 14, 1, true), sk(DOLL.pink, { flatShading: true, side: T.DoubleSide }));
  skirt.position.y = .48; skirt.castShadow = true; g.add(skirt);
  const band = new T.Mesh(new T.TorusGeometry(.205, .035, 8, 20), sk(DOLL.pinkDark)); band.rotation.x = Math.PI / 2; band.position.y = .635; g.add(band);
  const frill = new T.Mesh(new T.TorusGeometry(.39, .028, 6, 24), sk(DOLL.cream)); frill.rotation.x = Math.PI / 2; frill.position.y = .34; g.add(frill);
  return g;
}

function buildDollLeg() {
  const g = new T.Group();
  const sock = new T.Mesh(new T.CylinderGeometry(.075, .085, .30, 12), sk(0xfffaf2)); sock.position.y = .20; sock.castShadow = true; g.add(sock);
  const top = new T.Mesh(new T.TorusGeometry(.08, .018, 6, 14), sk(DOLL.pink)); top.rotation.x = Math.PI / 2; top.position.y = .33; g.add(top);
  const shoe = new T.Mesh(new T.SphereGeometry(1, 14, 10), sk(DOLL.pinkDark, { roughness: .7 })); shoe.scale.set(.105, .065, .15); shoe.position.set(0, .055, .07); shoe.castShadow = true; g.add(shoe);
  const strap = new T.Mesh(new T.TorusGeometry(.095, .02, 6, 14), sk(DOLL.pink)); strap.rotation.x = Math.PI / 2; strap.position.set(0, .095, .04); g.add(strap);
  return g;
}

function buildDollArm() {
  const g = new T.Group();
  const sleeve = new T.Mesh(new T.CylinderGeometry(.085, .10, .26, 12), sk(DOLL.pink)); sleeve.position.y = -.13; sleeve.castShadow = true; g.add(sleeve);
  for (const y of [-.09, -.18]) {
    const ring = new T.Mesh(new T.TorusGeometry(.092, .017, 6, 14), sk(DOLL.cream)); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
  }
  const cuff = new T.Mesh(new T.TorusGeometry(.095, .025, 6, 14), sk(DOLL.cream)); cuff.rotation.x = Math.PI / 2; cuff.position.y = -.26; g.add(cuff);
  const hand = new T.Mesh(new T.SphereGeometry(.078, 12, 10), sk(DOLL.skin, { roughness: .75 })); hand.position.y = -.34; hand.castShadow = true; g.add(hand);
  return g;
}

function buildDollWand() {
  const g = new T.Group();
  const stick = new T.Mesh(new T.CylinderGeometry(.018, .022, .50, 8), sk(DOLL.cream)); stick.position.y = .20; stick.castShadow = true; g.add(stick);
  const star = new T.Mesh(new T.OctahedronGeometry(.095, 0), new T.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xff8db0, emissiveIntensity: .8, roughness: .3 }));
  star.position.y = .50; star.scale.set(1, 1.15, .8); g.add(star);
  const aura = new T.Mesh(new T.SphereGeometry(.06, 8, 6), new T.MeshBasicMaterial({ color: 0xffe6f0 })); aura.name = 'dollAura'; aura.position.y = .50; g.add(aura);
  return g;
}

function resetRigForBody(w, body) {
  const doll = body === 'doll';
  for (const b of w.boots) {
    for (const c of b.children) c.visible = !doll;
    b.position.x = (b === w.boots[1] ? 1 : -1) * (doll ? .12 : .196);
  }
  w.arm.position.set(doll ? .30 : .433, doll ? .92 : 1.317, doll ? .02 : .037);
  w.offArm.position.set(doll ? -.30 : -.433, doll ? .92 : 1.317, doll ? .02 : .037);
  w.arm.rotation.set(0, 0, doll ? .95 : .51);
  w.offArm.rotation.set(0, 0, doll ? -.95 : -.286);
  w.grip.position.set(doll ? -.01 : .042, doll ? -.27 : -.532, doll ? .05 : .085);
  w.grip.rotation.set(0, 0, doll ? -.10 : -.84);
  if (w.light) w.light.position.y = doll ? .55 : 1.05;
  if (w.label) w.label.position.y = doll ? 2.2 : 3.1;
}

function dressDoll(w) {
  w.robeMat.color.set(DOLL.pink);
  const wear = (parent, k, build) => { const part = cached('doll:' + k, build); w.worn.push(part); parent.add(part); return part; };
  wear(w.body, 'head', buildDollHead);
  const sweater = wear(w.body, 'sweater', buildDollSweater);
  const main = sweater.getObjectByName('dollSweater');
  const oldSuit = w.suitMat;
  w.suitMat = (main ? main.material : sk(DOLL.pink)).clone();
  if (main) main.material = w.suitMat;
  if (oldSuit && oldSuit !== w.suitMat) oldSuit.dispose();
  wear(w.body, 'cat', buildDollCat);
  wear(w.body, 'skirt', buildDollSkirt);
  for (let i = 0; i < 2; i++) wear(w.boots[i], 'leg' + i, buildDollLeg);
  wear(w.arm, 'arm1', buildDollArm);
  wear(w.offArm, 'arm0', buildDollArm);
  const wand = wear(w.grip, 'wand', buildDollWand);
  w.aura = wand.getObjectByName('dollAura') || null;
  if (w.isLocal) w.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
}

export function performer(robeColor,label,isLocal){
  const root=new T.Group(),body=new T.Group(),arm=new T.Group(),offArm=new T.Group(),grip=new T.Group();
  const robeMat={color:new T.Color(robeColor)};
  const boots=[-1,1].map(s=>{
    const boot=cached('shoe',foot);boot.position.set(s*.196,0,.14);body.add(boot);return boot;
  });
  root.add(body,label);body.add(arm,offArm);arm.add(grip);
  arm.position.set(.433,1.317,.037);offArm.position.set(-.433,1.317,.037);
  arm.rotation.z=.51;offArm.rotation.z=-.286;
  grip.position.set(.042,-.532,.085);grip.rotation.z=-.84;
  const w={performer:true,root,body,arm,offArm,boots,grip,label,robeMat,isLocal,worn:[],bodyType:'wizard'};
  if(isLocal){
    w.light=new T.PointLight(0xd5adff,2.1,5,1.8);w.light.position.y=1.19;grip.add(w.light);
  }
  return w;
}
export function dress(w,g){
  const body=g.body==='doll'?'doll':'wizard';
  const key=[body,g.classId,g.gender,g.robeId,g.hatId,g.wandId,g.robeColor].join('|');
  if(w.gearKey===key)return;
  w.gearKey=key;
  w.bodyType=body;
  for(const part of w.worn)part.removeFromParent();
  w.worn=[];
  resetRigForBody(w,body);
  if(body==='doll'){ dressDoll(w); return; }
  const id=g.classId||'stage',f=g.gender==='female',base=new T.Color(g.robeColor??0x6d4fa3).getHex();
  const robe=R.gearById[g.robeId],hat=R.gearById[g.hatId],wand=R.gearById[g.wandId];
  const cloth=robe?.color??base,gold=robe?.trim??amber,stone=robe?.gem??0xffaf72;
  const style=hat?.hatStyle||({stage:'silk',card:'short',mentalist:'moon',escape:'lightning'})[id]||'short';
  const suitKey=[id,f,robe?.id||base].join('/');
  function wear(parent,k,build){
    const part=cached(k,build);w.worn.push(part);parent.add(part);return part;
  }
  w.robeMat.color.set(cloth);
  wear(w.body,'face'+id+f,()=>headpiece(f,id));
  const suit=wear(w.body,'suit'+suitKey,()=>coat(id,cloth,gold,stone,robe?.set,f));
  // Per-avatar vulnerability tint stays independent of the shared geometry.
  const oldSuit=w.suitMat;
  w.suitMat=suit.material.clone();
  suit.material=w.suitMat;
  if(oldSuit&&oldSuit!==w.suitMat)oldSuit.dispose();
  wear(w.body,'hat'+(hat?.id||style+base),()=>millinery(style,hat?.color??base,hat?.trim??amber,hat?.gem??0xff545c,hat?.set));
  for(const side of [-1,1])wear(side===1?w.arm:w.offArm,'arm'+side+(robe?.id||base),()=>sleeve(cloth,gold,side));
  const staff=wear(w.grip,'staff'+(wand?.id||'default'),()=>sceptre(wand?.fx||'white',wand?.color??velvet,wand?.trim??amber,wand?.gem??0xc293ff));
  w.aura=staff.children[2];
  if(w.isLocal){
    w.light.color.set(wand?.gem??0xc293ff);
    w.root.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  }
}

function mirror(createWizard,outfit){
  const stage=new T.Scene(),camera=new T.OrthographicCamera(-1.76,1.76,3.36,-.16,.1,20);
  camera.position.set(.06,.36,7);camera.rotation.x=-.05;
  stage.add(new T.HemisphereLight(0xfff3ef,0xcac4ff,1.74));
  for(const [x,y,z,c,v] of [[3,6,4,0xffedc2,2.08],[-3,3,-4,0x8bbfff,3.2]]){
    const light=new T.DirectionalLight(c,v);light.position.set(x,y,z);stage.add(light);
  }
  const w=createWizard(0x6d4fa3,'',false,true);
  stage.add(w.root);w.label.visible=false;
  w.arm.rotation.z=.55;w.grip.rotation.z=-.857;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(512,512,false);
  let previous='';
  return (el,g,angle)=>{
    const key=JSON.stringify(g)+angle;
    if(previous===key&&el.firstChild===renderer.domElement)return;
    el.replaceChildren(renderer.domElement);previous=key;
    outfit(w,g.classId,g.gender);dress(w,g);
    w.root.rotation.y=angle;
    // Leave clearance for the finial on either side as the preview turns.
    camera.position.x=.2*Math.cos(angle);
    renderer.render(stage,camera);
  };
}

// Original miniature illustrations, with the same gems as the 3D pieces.
const paths={
 heart:'M0 13C-31 -8 -9 -21 0 -9C9 -21 31 -8 0 13Z',
 star:'M0 -16L4 -5L16 -5L6 3L10 15L0 8L-10 15L-6 3L-16 -5L-4 -5Z',
 moon:'M7 -15C-20 -17 -20 17 7 15Q-9 0 7 -15Z',
 lightning:'M3 -16L-11 3H-2L-8 16L12 -5H3L10 -16Z'
};
export function icon(slot,item){
  const special=item?.set, gem=item?.gem||'#acbbca', color=item?.color||'#30405a', edge=item?.trim||'#95a4b9';
  const mark=(x,y,size,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})" fill="${gem}" stroke="${edge}" stroke-width="1.2">
    ${special?`<path d="${paths[special]}"/>`:'<circle r="12"/>'}<ellipse cx="-4" cy="-6" rx="3" ry="2" fill="#fff" opacity=".86" stroke="none"/></g>`;
  let draw;
  if(slot==='wand'){
    // Shape of each finial follows its 3D silhouette, even at phone size.
    const cutStone=`<path d="M0 -17L11 -7L10 8L0 17L-10 8L-11 -7Z" fill="${gem}"/>
      <path d="M0 -16L-10 -6L-5 7L0 15L5 -6Z" fill="#fff" opacity=".39" stroke="none"/>
      <path d="M5 -6L10 -7L9 8L0 16Z" fill="#261d58" opacity=".35" stroke="none"/>`;
    const core=`<path d="${paths[item?.set]||''}" fill="${gem}" stroke="${item?.set==='star'?'#ff9e22':edge}"/>`;
    const head={
      white:`<circle cy="-1" r="12" fill="#fffae3"/><path d="M-10 8H10L4 16H-4Z" fill="#835037"/>`,
      blue:`<path d="M-14 -4Q-19 15 0 18Q18 14 15 -4L10 6H-10Z" fill="${edge}"/>${cutStone}`,
      red:`<circle r="17" fill="${color}" stroke-width="2.4"/>${cutStone}`,
      heart:`<path d="M-10 -4L-22 -8L-18 1L-20 1L-11 9H11L20 1L18 1L22 -8L10 -4Z" fill="#ffead6"/>${core}
        <path d="M-11 -5Q-9 -10 -5 -8" fill="none" stroke="white" stroke-width="2.3"/>`,
      star:`<circle r="14" fill="${color}"/>${core}<path d="M0 -6L3 0L0 6L-3 0Z" fill="#fffade"/>`,
      moon:`<path d="M-9 16Q-25 0 -10 -15" fill="none"/>${core}
        <path transform="translate(7 0) scale(.41)" d="${paths.star}" fill="#ffe6a2" stroke="#fff8cd"/>`,
      lightning:`<path d="M-11 -12L-18 1H-12L-16 12L-6 2M13 -10L9 2H14L8 11L20 -1H15Z" fill="${edge}"/>${core}`
    }[item?.fx];
    draw=`<g transform="rotate(39 40 40)">
      <path d="M37 27H43L42 78L40 83L38 78Z" fill="${color}"/>
      <path d="M39 31V76" stroke="white" opacity=".46"/>
      <path d="M32 29L40 40L48 29L40 33Z M35 60H45V63H35Z M37 76H43L40 83Z" fill="${edge}"/>
      <g transform="translate(40 16)">${head||'<circle r="10" fill="#a988fa"/>'}</g></g>`;
  }else if(slot==='hat'){
    const wide=['heart','wide','lightning'].includes(item?.hatStyle);
    draw=`<path d="M4 57Q4 47 40 45T76 57Q73 70 40 69T4 57Z" fill="${color}"/>
      <path d="${wide?'M20 54L13 14Q40 6 67 14L60 54Z':'M17 54L31 21L54 8L46 24L63 54Z'}" fill="${color}"/>
      <path d="M18 45Q40 52 62 45L65 54Q40 62 15 54Z" fill="${edge}"/>
      <path d="M23 45L32 23L46 15" stroke="#fff" opacity=".32" fill="none"/>
      ${mark(40,48,.64)}`;
  }else{
    draw=`<path d="M28 10L40 17L52 10L68 20L76 48L64 53L56 35L65 69Q42 80 15 69L24 35L16 53L4 48L12 20Z" fill="${color}"/>
      <path d="M27 13L40 33L53 13M24 42H56M18 66Q40 76 62 66M38 42L32 71M42 42L48 71" fill="none" stroke-width="3"/>
      <path d="M15 22L27 14L11 44Z M30 44L22 65L31 68Z" fill="#fff" opacity=".24" stroke="none"/>
      ${mark(40,30,.59)}`;
  }
  return `<svg aria-hidden="true" viewBox="-4 -3 88 88" stroke="${edge}" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${draw}</svg>`;
}
const stat={wand:['atk','攻击'],hat:['def','防御'],robe:['hp','生命上限']};
const fmt=n=>n.toLocaleString('en-US');
const cabinet=`<div class="mwWorkshop">
  <div class="mwStage">
    <div class="mwSlots"></div>
    <div class="mwMirror">
      <div class="mwArch"></div><div class="mwStand"></div>
      <div class="mwFigure"></div>
      <div class="mwTurn"><button type="button" data-turn="-1" aria-label="向左转">‹</button>
      <span></span><button type="button" data-turn="1" aria-label="向右转">›</button></div>
    </div>
  </div>
  <section class="mwInventory">
    <div class="mwCollection"></div>
    <div class="mwTiles"></div>
    <div class="mwDetail" aria-live="polite"></div>
    <div class="mwButtons"></div>
  </section>
</div>`;
// Only the mirror wears uncommitted items. The actual avatar changes on server sync.
export function wardrobe({createWizard,outfit,identity,send,gold,near}){
  let slot='wand',selection='',all=false,confirm='',angle=-.15,draw,last='',items=[],where;
  const clear=()=>{selection=confirm='';all=false;angle=-.15;last='';};
  function mount(host,shop){
    if(!host.firstElementChild||!host.querySelector('.mwWorkshop')){
      host.innerHTML=cabinet;
      host.onclick=event=>{
        const b=event.target.closest('button');if(!b||b.disabled)return;
        const d=b.dataset,it=items.find(i=>selection?i.id===selection:i.slot===slot&&i.equipped);
        if(d.turn){angle+=Number(d.turn)*Math.PI/4;}
        else if(d.slot){slot=d.slot;clear();}
        else if(d.item){
          selection=d.item;all=false;confirm='';
          send({type:'questInteract',lineId:'sideDress',action:'tryOn'});
        }else if(d.act==='reset')clear();
        else if(d.act==='set'){all=!all;confirm='';}
        else if(d.act==='equip'&&it?.owned){
          send({type:'equipGear',slot,itemId:it.equipped?'none':it.id});clear();
        }else if(d.act==='shop'&&near()){
          document.getElementById('clothBtn').click();return;
        }else if(d.act==='buy'&&shop&&it&&!it.owned&&near()&&gold()>=it.price){
          if(confirm===it.id){send({type:'buyGear',itemId:it.id});clear();}
          else confirm=it.id;
        }else if(d.act==='cancel')confirm='';
        last='';render(host,shop);
      };
    }
  }
  function render(host,shop){
    const user=identity();if(!user)return;
    if(where!==host){clear();where=host;slot='wand';}
    if(!items.length){last='';host.textContent='正在读取装备…';return;}
    const sig=[selection,slot,all,angle,confirm,shop,gold(),user.classId,user.gender,user.color,near(),...items.map(i=>i.equipped?'e':i.owned?'o':'-')].join('|');
    if(last===sig)return;
    last=sig;
    mount(host,shop);
    const get=q=>host.querySelector(q);
    const focus=host.contains(document.activeElement)?document.activeElement.dataset:{};
    const equipped=s=>items.find(i=>i.slot===s&&i.equipped);
    const owned=equipped(slot);
    const selected=items.find(i=>i.id===selection)||owned;

    const trying=selected&&(!selected.equipped||all);
    const g={classId:user.classId,gender:user.gender,robeColor:user.color};
    get('.mwSlots').innerHTML=Object.entries(slots).map(([s,name])=>{
      const on=equipped(s);
      const preview=all&&selected?.set?items.find(i=>i.set===selected.set&&i.slot===s):s===slot?selected:on;
      g[s+'Id']=preview?.id||'';
      return `<button type="button" data-slot="${s}" aria-pressed="${slot===s}" title="${on?.name||'未装备'}" aria-label="${name} · ${on?.name||'未装备'}">
        <span class="mwSocket ${on?'':'empty'}">${icon(s,on)}</span>${name}</button>`;
    }).join('');
    get('.mwTurn span').textContent=all?'整套试穿':trying?'试穿中':'当前穿戴';
    draw??=mirror(createWizard,outfit);
    draw(get('.mwFigure'),g,angle);
    const choices=items.filter(i=>i.slot===slot);
    get('.mwCollection').innerHTML=`<b>${slots[slot]}</b><span>已拥有 ${choices.filter(i=>i.owned).length} / ${choices.length}</span>`;
    get('.mwTiles').innerHTML=choices.map(i=>`<button type="button" data-item="${i.id}" style="--gem:${i.gem}" aria-pressed="${selected?.id===i.id}" aria-label="试穿${i.name}，${i.equipped?'已装备':i.owned?'已拥有':fmt(i.price)+'金币'}">
      <span class="mwSocket"><i>${numbers[i.tier]}</i>${icon(slot,i)}${i.equipped?'<strong>✓</strong>':''}</span>
      <span>${i.equipped?'已装备':i.owned?'已拥有':`<span class="mwGold">${fmt(i.price)}</span>`}</span></button>`).join('');
    const [field,label]=stat[slot];
    const btn=(id,name,disabled=false)=>`<button type="button" data-act="${id}" ${disabled?'disabled':''}>${name}</button>`;
    let title='未装备'+slots[slot],desc='选择一件'+slots[slot]+'试穿',extra='',buttons='';
    if(selected){
      const i=selected,diff=i[field]-(owned?.[field]||0);
      title=i.name;
      const delta=diff?`<em class="${diff<0?'down':''}">${diff>0?'↑':'↓'} ${Math.abs(diff)}</em>`:'';
      desc=`${label} +${i[field]} ${delta}${i.fx?'　'+R.effects[i.fx].name+'弹道':''}`;
      if(i.set){
        const group=items.filter(j=>j.set===i.set);
        extra=`${R.effects[i.set].name}套装 · 已拥有 ${group.filter(j=>j.owned).length}/3`;
        buttons+=btn('set',all?'单件试穿':'整套试穿');
      }
      if(trying)buttons+=btn('reset','还原');
      if(i.owned)buttons+=btn('equip',i.equipped?'卸下':'装备');
      else if(shop){
        const shortage=i.price-gold();
        if(confirm===i.id&&shortage<=0){
          buttons=btn('cancel','取消')+btn('buy','确认购买 · '+fmt(i.price));
          extra='仅购买这件，买后自动装备';
        }else buttons+=btn('buy',shortage>0?'还差 '+fmt(shortage)+' 金':'购买 · '+fmt(i.price),shortage>0);
      }else if(near())buttons+=btn('shop','进店选购');
      else extra+=(extra?'　':'')+'奥莱街服饰店有售';
    }else extra=shop?'购买后自动装备':'前往奥莱街服饰店购买';
    get('.mwDetail').innerHTML=`<b>${title}</b><span>${desc}</span><small>${extra}</small>`;
    get('.mwButtons').innerHTML=buttons;
    for(const k of ['item','slot','act'])if(focus[k])get('[data-'+k+'="'+focus[k]+'"]')?.focus({preventScroll:true});
  }
  function update(next){
    const current=list=>list.find(i=>i.slot===slot&&i.equipped)?.id;
    if(current(items)!==current(next))clear();
    items=next;
  }
  return {clear,render,update};
}
