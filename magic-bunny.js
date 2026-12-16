// 魔法小兔 4.0 · Three.js r160 · +Y up, +Z forward. No textures or network.
import * as T from 'three';

const PI=Math.PI, TAU=PI*2, {sin,cos,sqrt,pow,abs}=Math;
const C=x=>new T.Color(x), mix=(a,b,t)=>a+(b-a)*t, clamp=x=>Math.min(1,Math.max(0,x));
const cream=0xfff1da, milk=0xfff6ed, skin=0xffd9bb, blush=0xff9399;
const hair=0x221826, light=0x493848, shade=0x120d1a;
const lilac=0xb18bed, pink=0xb17aef, deep=0x55368d, ink=0x261923, velvet=0x272038, gold=0xffc462;
const V=(...a)=>new T.Vector3(...a);
function color(a,b,f){return C(a).lerp(C(b),clamp(f));}

// Combine static shapes in their moving parent. All color gradients are baked into vertices.
function batch(){
  const xyz=[],rgb=[],normal=[],ids=[];
  function add(g,col,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z));
    const {position:p,normal:n,color:c}=g.attributes,base=xyz.length/3;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),d=p.getZ(i);
      const k=c?new T.Color().fromBufferAttribute(c,i):typeof col==='function'?col(a,b,d):C(col);
      xyz.push(a,b,d);rgb.push(k.r,k.g,k.b);normal.push(n.getX(i),n.getY(i),n.getZ(i));
    }
    if(g.index)for(const k of g.index.array)ids.push(base+k);
    else for(let i=0;i<p.count;i++)ids.push(base+i);
    g.dispose();
  }
  function grid(m,n,fn,c,closed=false,reverse=false){
    const vs=[],cs=[],idx=[],stride=closed?m:m+1;
    for(let j=0;j<=n;j++)for(let i=0;i<stride;i++){
      const u=i/m,v=j/n,p=fn(u,v),col=typeof c==='function'?c(u,v,...p):C(c);
      vs.push(...p);cs.push(col.r,col.g,col.b);
      if(i<m&&j<n){
        const a=j*stride+i,b=j*stride+(i+1)%stride;
        if(reverse)idx.push(a,a+stride,b,b,a+stride,b+stride);
        else idx.push(a,b,a+stride,b,b+stride,a+stride);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vs,3));
    g.setAttribute('color',new T.Float32BufferAttribute(cs,3));g.setIndex(idx);g.computeVertexNormals();add(g);
  }
  function orb(c,x,y,z,w,h,d,rz=0,ry=0,rx=0,n=9){
    add(new T.SphereGeometry(1,n,Math.max(5,Math.round(n*.65))).scale(w,h,d),c,x,y,z,rx,ry,rz);
  }
  function lathe(c,rows,m=18){
    grid(m,rows.length-1,(u,v)=>{
      const [y,w,d=w,x=0,z=0]=rows[Math.round(v*(rows.length-1))];
      return [x+w*sin(TAU*u),y,z+d*cos(TAU*u)];
    },c,true);
  }
  function line(c,points,r,segments=6,sides=5){
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>V(...p))),segments,r,sides,false),c);
  }
  function ring(c,x,y,z,r,t,scaleZ=1,rx=PI/2,ry=0,rz=0){
    const g=new T.TorusGeometry(r,t,5,20);g.rotateX(rx);g.scale(1,1,scaleZ);add(g,c,x,y,z,0,ry,rz);
  }
  function relief(c,shape,x,y,z,depth=.015,b=.004,ry=0,rz=0,rx=0){
    if(Array.isArray(shape))shape=new T.Shape(shape.map(p=>new T.Vector2(...p)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelThickness:b,bevelSize:b,bevelSegments:1,curveSegments:3});
    g.translate(0,0,-depth/2);add(g,c,x,y,z,rx,ry,rz);
  }
  function finish(name){
    const geo=new T.BufferGeometry();
    for(const [key,array] of [['position',xyz],['color',rgb],['normal',normal]])
      geo.setAttribute(key,new T.Float32BufferAttribute(array,3));
    geo.setIndex(ids);geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.81,metalness:0}));
    mesh.name=name;mesh.material.name=name+' / lilac';mesh.userData.sharedPart=true;mesh.castShadow=true;
    return mesh;
  }
  return {grid,add,orb,lathe,ring,relief,line,finish};
}
function bow(k,x,y,z,r,ry=0,rz=0,c=pink){
  const place=(dx,dy,dz)=>[x+(dx*cos(rz)-dy*sin(rz))*cos(ry)+dz*sin(ry),y+dx*sin(rz)+dy*cos(rz),z-(dx*cos(rz)-dy*sin(rz))*sin(ry)+dz*cos(ry)];
  for(const s of [-1,1]){
    k.orb(c,...place(s*r*.52,.02*r,0),r*.55,r*.39,r*.215,rz+s*.25,ry);
    k.orb(color(c,deep,.34),...place(s*r*.36,0,r*.17),r*.26,r*.085,r*.052,rz+s*.2,ry,0,6);
    k.orb(c,...place(s*r*.33,-r*.47,-r*.03),r*.175,r*.51,r*.09,rz+s*.43,ry,0,7);
  }
  k.orb(color(c,milk,.26),...place(0,0,r*.12),r*.245,r*.245,r*.2,rz,ry,0,8);
}
function makeHead(){
  const k=batch(),Y=1.966;
  // Full low cheeks taper into a shallow chin. All features use this same surface.
  function section(y){
    const t=(y-Y)/.55;
    const f=pow(Math.max(0,1-pow(abs(t),t<0?2.18:2)),t<0 ? .454 : .5);
    const cheek=Math.exp(-(((y-1.742)/.143)**2));
    return [.664*f*(1+.039*cheek),.586*f,.077+.018*cheek];
  }
  const hfx=(x,y)=>{
    const [w,d,z]=section(y);
    return z+d*sqrt(Math.max(0,1-(x/w)**2));
  };
  k.grid(48,30,(u,v)=>{
    const y=Y-.55*cos(PI*v),[w,d,z]=section(y);
    return [w*sin(TAU*u),y,z+d*cos(TAU*u)];
  },(u,v,x,y,z)=>{
    const c=color(0xffccb1,0xffe2c7,.61+(y-1.54)*.98);
    const blushWeight=Math.exp(-(((abs(x)-.415)/.135)**2+((y-1.692)/.084)**2))*clamp(z*4);
    return c.lerp(C(blush),blushWeight*.89);
  },true);

  // Curved graphics sit on the cheek surface, with a second, inset catchlight.
  function faceOval(cx,cy,w,h,lift,paint,shape=1){
    const signed=(x)=>Math.sign(x)*pow(abs(x),shape);
    k.grid(18,3,(u,v)=>{
      const a=TAU*u,r=1-.999*v;
      const x=cx+signed(cos(a))*w*r,y=cy+signed(sin(a))*h*r;
      return [x,y,hfx(x,y)+lift+.009*(1-r*r)];
    },paint,true);
  }
  for(const s of [-1,1]){
    const x=s*.315,y=1.816;
    faceOval(x,y,.107,.125,.008,(u,v,a,b)=>color(0x150f1b,0x543134,(1.808-b)*5),.84);
    faceOval(x-s*.006,y+.055,.052,.037,.024,0xfff9ea,.84);
    faceOval(x+s*.048,y-.057,.012,.011,.021,0xffdfa8);
    k.line(ink,[[x+s*.065,1.899,hfx(x+s*.065,1.899)+.013],[x+s*.091,1.908,hfx(x+s*.091,1.908)+.013],[x+s*.102,1.923,hfx(x+s*.102,1.923)+.013]],.008,4);
    for(let a=-1;a<=1;a++){
      const cx=s*(.41+a*.031);
      k.line(0xffac9f,[[cx-.005,1.678,hfx(cx-.005,1.678)+.005],[cx+.006,1.705,hfx(cx+.006,1.705)+.005]],.0045,2);
    }
    k.orb(skin,s*.647,1.858,.049,.07,.099,.081);
  }
  // One curved smile with raised corners and a softly lit interior.
  k.grid(26,5,(u,v)=>{
    const t=sin((u-.5)*PI*.994),x=.085*t;
    const round=sqrt(Math.max(0,1-t*t));
    const y=1.673+.023*t*t+.009*round-(.022*round+.039*round*round)*(1-v);
    return [x,y,hfx(x,y)+.005];
  },(u,v)=>{
    const t=sin((u-.5)*PI*.994);
    return color(0xff9999,0xb53b4c,clamp((v-.38+.34*t*t)*6)*.87);
  });
  // Cap and continuous, rounded bob behind the fringe.
  const hy=2.118;
  k.grid(40,14,(u,v)=>{
    const a=TAU*u,front=cos(a),edge=1.715+1.052*(1-clamp((front-.17)*1.8));
    const q=mix(edge,.002,v);
    return [.747*sin(q)*sin(a),hy+.666*cos(q),.708*sin(q)*cos(a)-.021];
  },(u,v,x,y)=>color(shade,light,.25+(y-1.65)*.34+.06*cos(u*TAU*13)),true);
  // Scalloped fringe panels with shallow seams.
  function bang(left,right,bottom,slant,swirl,bulge){
    k.grid(7,10,(u,v)=>{
      const ang=mix(left,right,u)+swirl*v;
      const q0=1.57+(hy-bottom)/.666+slant*(u-.5)-.012*Math.cos(u*TAU);
      const q=mix(q0,.12,v);
      const r=(mix(1.034,.987,v*v)+(.024+bulge)*sin(PI*u)*sin(PI*(.19+.81*v)))*sin(q);
      return [.747*r*sin(ang),hy+mix(.672,.659,v*v)*cos(q),.708*r*cos(ang)-.02];
    },(u,v)=>color(shade,light,.31+.16*sin(v*PI)+.16*sin(PI*u)+.29*Math.exp(-(((v-.198)*11)**2))));
  }
  bang(-.68,-.31,2.027,.026,.24,.014);bang(-.31,.012,2.012,.003,.14,.015);
  bang(.011,.324,2.023,-.007,.073,.004);bang(.321,.57,2.042,-.063,-.05,.012);
  for(const s of [-1,1]){
    // A pair of cheek wisps on each side. Tapered, bent sections.
    const strand=(rows,c,lightColor,side=s)=>k.lathe((u,v)=>color(c,lightColor,.25+.53*v+.155*cos(u*TAU)),rows.map(([y,x,z,w,d])=>[y,w,d,side*x,z]),12);
    strand([[1.457,.485,.430,.004,.005],[1.574,.558,.418,.029,.04],[1.759,.602,.391,.045,.078],[2.066,.621,.351,.083,.112],[2.32,.555,.33,.119,.118],[2.501,.429,.345,.094,.077],[2.599,.32,.326,.018,.012]],hair,light);
    strand([[1.595,.654,.267,.003,.002],[1.82,.666,.243,.031,.043],[2.067,.658,.246,.085,.093],[2.366,.573,.28,.089,.074],[2.56,.385,.31,.019,.017]],shade,light);
    k.orb(0xffc25a,s*.699,1.795,.096,.029,.035,.027,0,0,0,7);
  }
  // Curved locks that frame the upper face.
  for(const s of [-1,1]) {
    k.grid(8,10,(u,v)=>{
      const a=s*(mix(.47,1.29,u)+.23*(1-v)-.23*v);
      const q=mix(1.72-.18*Math.pow(2*u-1,2)+.069*u,.31,v);
      const r=sin(q)*(mix(1.035,.989,v*v)+.086*sin(PI*u)*sin(PI*(.23+.77*v)));
      return [.747*r*sin(a),hy+mix(.682,.657,v*v)*cos(q),.708*r*cos(a)-.02];
    },(u,v)=>color(shade,light,.37+.23*sin(v*PI)+.17*sin(u*PI)+.16*Math.exp(-(((v-.224)*11)**2))),false,s<0);
  }

  k.lathe((u,v)=>color(shade,light,.15+.38*v+.07*cos(u*TAU*13)),[[1.397,.02,.02,0,-.196],[1.456,.342,.261,0,-.206],[1.595,.548,.445,0,-.159],[1.79,.663,.547,0,-.121],[2.02,.69,.59,0,-.076],[2.255,.64,.586,0,-.063]],28);
  const mesh=k.finish('Bunny');
  // Soften the crown above the fringe, retaining the silhouette of the clips.
  const {position,normal}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),h=clamp((y-1.99)/.794);
    const scale=1+.048*h*(2-h);
    const slope=h>0 ? .096*(1-h)/.794 : 0,dy=1-.14*h;
    const x=position.getX(i),z=position.getZ(i);
    position.setXYZ(i,x*scale,y-.05558*h*h,z);
    const n=V(normal.getX(i)/scale,(normal.getY(i)-x*slope*normal.getX(i)/scale)/dy,normal.getZ(i)).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  mesh.geometry.computeBoundingSphere();
  return mesh;
}



function tail(s) {
  const k=batch();
  const lock=(rows,c1,c2)=>k.lathe((u,v)=>color(c1,c2,.16+.34*v+.26*sin(PI*v)+.1*cos(TAU*3*u)+.16*cos(3*PI*v)),rows.map(([y,x,z,w,d])=>[y,w,d,x*s,z]),14);
  lock([[.949,.711,-.118,.002,.003],[.984,.791,-.137,.075,.079],[1.078,.839,-.151,.135,.12],[1.255,.857,-.184,.158,.146],[1.49,.806,-.173,.165,.159],[1.697,.812,-.138,.181,.168],[1.888,.841,-.123,.154,.149],[2.017,.814,-.123,.132,.127],[2.091,.728,-.103,.083,.097],[2.106,.67,-.105,.013,.013]],shade,0x463749);
  lock([[1.07,1.01,-.034,.003,.003],[1.143,.947,-.012,.058,.065],[1.36,.861,-.035,.079,.079],[1.61,.858,-.011,.073,.063],[1.835,.895,-.019,.084,.066],[1.951,.851,-.04,.066,.066],[2.067,.73,-.081,.02,.022]],hair,light);
  lock([[1.125,.693,.007,.002,.002],[1.257,.74,-.024,.053,.067],[1.497,.725,-.04,.075,.083],[1.735,.766,.009,.085,.09],[1.945,.773,-.006,.072,.066],[2.079,.711,-.056,.02,.02]],shade,0x50394a);
  k.orb(0x8655b5,s*.756,2.054,-.08,.128,.083,.18,s*.53);
  bow(k,s*.806,2.036,.111,.131,s*.48,-s*.22,0xb17bef);
  return k.finish('Pigtail');
}
function star(k,x,y,z,r,ry=0,rz=0){
 const points=Array.from({length:10},(_,i)=>[sin(i*PI/5)*r*(i%2?.48:1),cos(i*PI/5)*r*(i%2?.48:1)]);
 k.relief(gold,points,x,y,z,r*.24,r*.069,ry,rz);
}
function hat(){
 const k=batch();
 // Wide asymmetric brim with a rolled binding, shaded lining and gathers.
 const band=(rows,m=90)=>k.grid(m,rows.length-1,(u,v)=>{
   const [r,y,frill=0]=rows[Math.round(v*(rows.length-1))];
   const a=TAU*u,w=cos(a*13+.27);
   const rise=(.064*sin(a-.39)-.046*cos(3*a+.8)+.026*sin(5*a)+.105*cos(a))*r*r;
   return [(r+frill*w*.47)*sin(a),2.385+rise+y+frill*w,(r+frill*w*.47)*cos(a)*.925-.029];
 },(u,v)=>{const [, ,f,c]=rows[Math.round(v*(rows.length-1))];return C(c).multiplyScalar(1+f*4.8*cos(u*TAU*13+.27));},true);
 band([[.594,.021,0,0x2b203b],[.835,-.047,0,0x23192e],[1.031,-.039,0,0x261d3a],[1.083,-.012,0,0x352846],[1.086,.012,0,0x554265],[1.068,.035,0,0x44334f],[.878,.051,0,0x362a46],[.587,.115,0,0x211b32]]);
 band([[.854,-.039,.003,0x573470],[.986,-.106,.028,0x9d68cb],[1.074,-.146,.048,0xc090f2],[1.088,-.141,.049,0xe1bcff],[1.087,-.123,.048,0xe2bcff],[1.066,-.105,.044,0xca99f3],[1.01,-.037,.019,0xb376dd],[.965,.002,0,0x7548a1]]);
 // Soft cone follows a bent centerline; cross sections turn with the tip.
 const control=[
  [0,2.391,.744,0],[0,2.525,.734,0],[-.016,2.69,.649,.02],[-.021,2.76,.617,.013],[-.017,2.809,.591,.041],
  [-.003,2.866,.545,.12],[.025,2.977,.448,.205],[.081,3.116,.353,.44],[.184,3.235,.265,.71],[.325,3.309,.186,1.19],
  [.469,3.322,.131,1.67],[.614,3.287,.087,2.02],[.727,3.19,.051,2.31],[.819,3.058,.004,2.69]];
 const rings=Array.from({length:control.length*2-1},(_,i)=>{const j=i>>1;return i%2?control[j].map((x,k)=>.5625*(x+control[j+1][k])-.0625*(control[Math.max(0,j-1)][k]+control[Math.min(j+2,control.length-1)][k])):control[j]});
 k.grid(28,rings.length-1,(u,v)=>{
   const [x,y,r,q]=rings[Math.round(v*(rings.length-1))],a=u*TAU,d=r*(1+.018*cos(6*a+v*9));
   return [x+sin(a)*d*cos(q),y-d*sin(q)*sin(a)+.021*sin(a*3+v*7)*(1-v),-.041+d*.928*cos(a)];
 },(u,v)=>color(0x20182e,0x4b385e,.17+.57*v+.09*cos(5*TAU*u+v*5)),true);
 const tape=[[2.459,.717,0x60378e],[2.501,.764,0xdfabff],[2.552,.764,0xbf86ef],[2.634,.727,0x9762d9],[2.67,.711,0xba8df2],[2.69,.643,0xd5a5ff]];
 k.grid(36,5,(u,v)=>{
  const [y,r]=tape[Math.round(v*5)],a=TAU*u;
  return [r*sin(a)-.012*v,y+.021*sin(a-.6)+.009*cos(3*a),-.041+r*cos(a)*.938];
 },(u,v)=>C(tape[Math.round(v*5)][2]),true);
 bow(k,-.503,2.64,.581,.261,-.697,.193,0xaf71e1);
 star(k,-.565,2.631,.646,.085,-.71,.13);
 k.line(gold,[[.811,3.07,-.041],[.82,3.015,-.039],[.823,2.979,-.037]],.011,3);
 star(k,.822,2.907,-.037,.091,0,-.14);
 return k.finish('Bent hat');
}


function outfit(){
 const k=batch();
 // Lilac blouse with short collar and black satin tie.
 k.lathe((u,v)=>color(0x905bbf,0xe0baff,.38+.47*v),[[.721,.26,.19],[.9,.283,.22],[1.145,.29,.224],[1.25,.282,.207],[1.31,.251,.191],[1.365,.183,.148],[1.407,.134,.127]]);
 k.lathe(skin,[[1.326,.141],[1.532,.18]]);
 k.lathe(0xe2c3ff,[[1.296,.161],[1.334,.196],[1.378,.18],[1.397,.131]]);
 // Pleated skirt, with a dark satin stripe and scalloped white petticoat.
 const layers=[
  [.011,.474,0,0x4d325f],[.399,.437,.009,0xaf8db7],[.489,.411,.021,0xe1d2f3],
  [.506,.377,.024,0xe2c9ec],[.518,.384,.026,0xfff3f7],[.519,.404,.026,0xfff7f9],[.498,.421,.028,0xfff2fc],
  [.508,.47,.028,0xe8dafa],[.529,.493,.028,0x8154b4],[.536,.51,.027,0xcda4fa],[.534,.533,.025,0xcea2fb],
  [.53,.542,.025,0x332342],[.524,.568,.024,0x342148],[.52,.573,.024,0xcda1fb],[.49,.668,.021,0xae7bea],
  [.437,.741,.013,0xd0a3fa],[.436,.754,.013,0xe9c5ff],[.426,.77,.012,0xc08bec],[.335,.824,.007,0xb988ef],
  [.264,.884,.006,0x8454b8],[.01,.921,0,0x614273]];
 k.grid(60,layers.length-1,(u,v)=>{
   const i=Math.round(v*(layers.length-1)),[r,y,d]=layers[i],a=u*TAU,fold=cos(12*a+.21);
   const radius=r+d*fold;
   return [radius*sin(a),y+.008*fold+(i>=2&&i<=6?.011*cos(30*a):0),radius*.873*cos(a)];
 },(u,v)=>C(layers[Math.round(v*(layers.length-1))][3]).multiplyScalar(.893+.17*cos(12*u*TAU+.21)),true);
 // Fitted black waistcoat splits into two long, softly rounded points.
 const vest=[[.655,.553,.49,.168],[.676,.546,.483,.16],[.812,.414,.367,.042],[.906,.327,.268,0],[.965,.313,.251,0],[1.057,.308,.247,0],[1.187,.309,.239,0],[1.295,.288,.215,0],[1.354,.2,.173,0]];
 k.grid(48,vest.length-1,(u,v)=>{
   const j=Math.round(v*(vest.length-1)),[y,w,d,f]=vest[j],opening=[.075,.062,.025,0,0,.087,.395,.538,.646][j];
   const a=opening+(TAU-2*opening)*u,delta=f*clamp(abs(Math.min(a,TAU-a)-.71)*1.94);
   const r=w-delta*.792-.032*clamp((Math.min(a,TAU-a)-1.055)*4)*(1-v);
   return [r*sin(a),y+delta,(d-delta*.696-.037*clamp((Math.min(a,TAU-a)-1.055)*4)*(1-v))*cos(a)];
 },(u,v)=>color(0x160f24,0x372c4b,.38+.21*cos(u*TAU*8)+.26*v),false);
 for(const s of [-1,1]){
   k.relief(0xb091db,[[0,-.145],[s*.136,.034],[s*.103,.038],[s*.133,.107],[s*.078,.145]],s*.045,1.19,.243,.018,.005,s*.426,-s*.04,-.147);
   k.relief(0xf0d7ff,[[0,0],[s*.106,-.087],[s*.171,.009],[s*.104,.051]],s*.006,1.309,.193,.021,.005,s*.36,0,.199);
   for(const y of [.918,1.007])k.orb(gold,s*.087,y,.26,.025,.026,.023,0,s*.213,0,8);
   bow(k,s*.357,.594,.344,.08,s*.742,-s*.083,0x9660ca);
 }
 k.relief(0x231931,[[-.021,.091],[.02,.091],[.053,-.051],[0,-.106],[-.053,-.051]],0,1.17,.254,.024,.003,0,0,-.065);
 k.relief(0x332840,[[-.039,.029],[.039,.029],[.024,-.027],[-.024,-.027]],0,1.282,.239,.03,.005);
 k.orb(0xffc361,0,1.284,.261,.017,.017,.01,0,0,0,7);
 bow(k,0,.926,-.307,.191,PI,0,0xaa7ade);
 return k.finish('Vest');
}
function sleeve(s){
 const k=batch(),rows=[
  [-.292,.069,0x382449],[-.388,.118,0x4e336d],[-.435,.136,0x70499a],[-.442,.146,0xf4deff],[-.437,.151,0xfff3ff],
  [-.413,.15,0xeccfff],[-.404,.147,0x9b65cf],[-.379,.139,0xb888ea],[-.367,.135,0x3a274c],[-.35,.129,0x382344],
  [-.342,.129,0xc79ffa],[-.222,.103,0xb68ce5],[-.16,.092,0xb685ee],[-.076,.103,0xd0a9fb],
  [.002,.098,0xd9b6ff],[.063,.071,0xb78fe8],[.083,.004,0x9f77cf]];
 k.grid(18,rows.length-1,(u,v)=>{
   const [y,r]=rows[Math.round(v*(rows.length-1))],a=u*TAU,t=clamp(-y/.442),d=t**3,f=cos(6*a);
   return [s*t*.04+(r+.004*f*d)*sin(a),y+.014*d*(1+s*sin(a))+.005*f*d,t*.064+(r+.004*f*d)*cos(a)];
 },(u,v)=>C(rows[Math.round(v*(rows.length-1))][2]),true);
 return k.finish('Cuff');
}
function mitten(s){
 const k=batch();
 k.lathe(skin,[[-.522,.056],[-.408,.071],[-.37,.052]].map(([y,r])=>[y,r,r,-s*y*.125,-y*.17]),10);
 k.orb(skin,s*.068,-.505,.098,.096,.104,.095,.13*s,0,0,12);
 k.orb(skin,s*.013,-.477,.162,.044,.053,.044,.27*s,0,0,9);
 return k.finish('Mitten');
}
function boot(s){
 const k=batch(),x=.162*s;
 k.lathe(skin,[[.324,.075,.075,x],[.585,.083,.08,x]],12);
 k.lathe((u,v)=>color(0x20182e,0x3c2e48,.22+.46*v),[[.082,.078,.078,x],[.194,.073,.073,x],[.323,.084,.084,x],[.37,.081,.081,x]],14);
 k.ring(0x20172d,x,.36,0,.079,.009);
 const rows=[[.007,.001,.001,0x160f21],[.007,.081,.131,0x160f21],[.012,.106,.161,0x231a30],[.032,.116,.164,0x31283d],[.045,.119,.165,0x171222],[.055,.117,.167,0x352940],[.094,.114,.156,0x3e3049],[.133,.093,.122,0x32243b],[.149,.068,.077,0x271d39],[.149,.001,.001,0x191226]];
 k.lathe((u,v)=>C(rows[Math.round(v*(rows.length-1))][3]),rows.map(([y,w,d])=>[y,w,d,x,.052]),16);
 k.orb(0x554261,x,.146,.093,.104,.026,.033,0,0,0,9);
 k.orb(gold,x+s*.067,.157,.114,.023,.02,.013,0,0,0,7);
 return k.finish('Mary Jane');
}


const layout=[
 ['Body',-1,0,.544,0],['Head',0,0,1.473,.016],
 ['ArmL',0,.262,1.245,.05],['ArmR',0,-.262,1.245,.05],
 ['HandL',2,.319,.807,.135],['HandR',3,-.319,.807,.135],
 ['LegL',0,.162,.535,0],['LegR',0,-.162,.535,0],
 ['TailL',1,.753,2.06,-.08],['TailR',1,-.753,2.06,-.08]];
const pivot=i=>V(...layout[i].slice(2));
const rest=i=>i===2?.725:i===3?-.452:0;
const bind=(i,p)=>i===4||i===5?p.sub(pivot(i-2)).applyAxisAngle(V(0,0,1),rest(i-2)).add(pivot(i-2)):p;
function buildGeometry(){
 const parts=[[makeHead(),1],[hat(),1],[outfit(),0]];
 for(let i=0;i<2;i++){
  const s=i?-1:1;
  parts.push([tail(s),8+i],[sleeve(s),2+i],[mitten(s),4+i],[boot(s),6+i]);
 }
 const p=[],c=[],n=[],joints=[],weights=[],tri=[],pt=V(),normal=V(),a=V(),b=V(),d=V();
 for(const [mesh,id] of parts){
   const geom=mesh.geometry,att=geom.attributes,base=p.length/3,arm=id>=2&&id<=5;
   const q=new T.Quaternion().setFromAxisAngle(V(0,0,1),arm?rest(id<4?id:id-2):0);
   for(let i=0;i<att.position.count;i++){
     pt.fromBufferAttribute(att.position,i);
     if(arm)pt.applyQuaternion(q).add(pivot(id<4?id:id-2));
     normal.fromBufferAttribute(att.normal,i).applyQuaternion(q).normalize();
     if(normal.lengthSq()<.5)normal.set(0,1,0);
     p.push(...pt);n.push(...normal);c.push(att.color.getX(i),att.color.getY(i),att.color.getZ(i));
     joints.push(id,0,0,0);weights.push(1,0,0,0);
   }
   const idx=geom.index.array;
   for(let i=0;i<idx.length;i+=3){
    const x=base+idx[i],y=base+idx[i+1],z=base+idx[i+2];
    a.fromArray(p,x*3);b.fromArray(p,y*3);d.fromArray(p,z*3);
    if(b.sub(a).cross(d.sub(a)).lengthSq()>1e-18)tri.push(x,y,z);
   }
   geom.dispose();mesh.material.dispose();
 }
 const g=new T.BufferGeometry();
 for(const [key,v] of [['position',p],['color',c],['normal',n]])g.setAttribute(key,new T.Float32BufferAttribute(v,3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 // Local contact shade, baked once against the rest shape.
 const shade=atob(AO);
 if(shade.length===p.length/3)for(let i=0;i<shade.length;i++){
  const k=Math.min(.94,shade.charCodeAt(i)/255),col=g.attributes.color;
  const f=.75*k;
  col.setXYZ(i,col.getX(i)*(1-.91*f),col.getY(i)*(1-f),col.getZ(i)*(1-.827*f));
 }
 g.setIndex(tri);g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}
const lengths={Idle:4,Walk:.88,Run:.58,Jump:.74,Attack:.57,Cast:1.04,Hit:.42,Down:1.06};
function pose(name,t){
 const e=t*TAU,m=sin(e),h=sin(e*2),wave=sin(e-.67),run=name==='Run',walk=name==='Walk'||run;
 const bump=(on,peak,off)=>t<=on||t>=off?0:.5-.5*cos(PI*(t<peak?(t-on)/(peak-on):1+(t-peak)/(off-peak)));
 let lift=0,lean=0,yaw=0,roll=0,nod=0,turn=0,tilt=.039;
 let arm=-.364,free=-.095,reach=0,spread=0,other=0,pitch=.293,slant=.445,aim=0,leg=0,otherLeg=0,swing=0,flutter=0,lower=0;
 if(name==='Idle'){
  const curious=bump(.18,.39,.79);
  lift=.007*(1-cos(2*e));nod=.023*h-.042*curious;turn=-.077*curious;tilt=.036+.095*curious-.019*m;
  yaw=.025*m;spread=.024*h;other=-.031*h;arm+=.034*m;free-=.045*m;pitch+=.037*h;swing=.048*wave;flutter=.023*h;
 }else if(walk){
  const s=run?.63:.442;
  leg=-m*s;otherLeg=m*s;lift=(run?.082:.042)*m*m;lean=run?.115:.045;roll=.042*m;yaw=-m*.091;
  tilt=-.026*m;nod=-.58*lean+.022*h;turn=-yaw*.68;
  arm+=m*(run?.138:.117);free-=m*(run?.59:.4);other=-.056*wave;spread=.045*wave;
  pitch+=m*.106;slant+=wave*.047;swing=(run?.28:.17)+.085*wave;flutter=.066*cos(2*e-.4);
 }else if(name==='Jump'){
  const p=bump(.1,.46,.84),s=bump(0,.11,.25)+bump(.69,.85,1);
  lift=.024*s+.038*p+.016*sin(PI*t);lean=.15*s-.049*p;nod=.095*s-.102*p;
  leg=-.56*p;otherLeg=.67*p;arm-=.704*p;spread=.319*p;other=-.758*p;free-=.49*p;pitch+=.12*p;slant+=.194*p;
  swing=.28*p;flutter=.24*p;
 }else if(name==='Attack'||name==='Cast'){
  const magic=name==='Cast',wind=bump(0,magic?.32:.228,magic?.57:.464),strike=bump(magic?.34:.244,magic?.587:.454,1),snap=bump(magic?.395:.3,magic?.65:.52,.965);
  yaw=.077*wind-.29*strike;lean=-.084*wind+.162*strike;
  nod=.038*wind-.061*strike;turn=-yaw*.78;roll=-.047*wind+.044*strike;lift=.023*wind;
  spread=wind*(magic?.049:.185)-.04*strike;reach=.082*wind+.039*strike;
  arm-=wind*(magic?1.413:.271)+strike*1.135;free+=strike*.59-wind*.22;other-=.33*wind+.21*strike;
  pitch-=.064*wind;pitch+=.912*strike+.343*snap;slant+=.19*wind-.369*strike;aim=-.19*strike;
  swing=.26*wind+.31*snap;flutter=.11*snap;
 }else if(name==='Hit'){
  const p=bump(0,.27,1);lean=-.26*p;nod=-.159*p;roll=-.093*p;free-=.57*p;arm-=.27*p;pitch-=.08*p;tilt+=.13*p;swing=-.32*p;
 }else if(name==='Down'){
  const p=.5-.5*cos(PI*clamp(t/.79)),bounce=bump(.79,.876,1);
  lean=-1.56*p+.037*bounce;lift=-.091*p+.498*p**5+.023*bounce+.028*bump(0,.255,.439);nod=.104*p;tilt=.09*p;arm-=.121*p;free-=.18*p;
  spread=.515*p;other=-.62*p;pitch-=.55*p;slant+=.91*p;lower=-.17*p;leg=.34*p;otherLeg=.267*p;
 }
 const rotations=[[lean,yaw,roll],[nod,turn,tilt],[arm,reach,spread],[free,0,other],
 [0,0,0],[0,0,0],[leg-lean*.63*(walk?1:0),0,0],[otherLeg-lean*.63*(walk?1:0),0,0],
 [swing,0,.034+flutter-tilt*.56],[swing,0,-.034-flutter-tilt*.56]];
 // Prevent the soles from clipping the floor in the support phase.
 const rot=rotations.map((v,i)=>new T.Quaternion().setFromEuler(new T.Euler(...v,'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),rest(i))));
 const target=new T.Quaternion().setFromEuler(new T.Euler(pitch,aim,-slant,'YXZ'));
 rot[4].copy(rot[0]).multiply(rot[2]).invert().multiply(target).multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),1.052));
 if(walk||name==='Attack'||name==='Cast'||name==='Hit'){
  let low=1;
  for(const i of [6,7])for(const z of [-.086,.179]){
   const pt=V(0,-.528,z).applyQuaternion(rot[i]).add(pivot(i)).sub(pivot(0)).applyQuaternion(rot[0]).add(pivot(0));
   low=Math.min(low,pt.y);
  }
  lift+=.006-low;
 }
 return {rot,pos:[0,.544+lift,lower]};
}
function clips(){
 return Object.entries(lengths).map(([name,length])=>{
  const count=name==='Idle'?36:24,keys=Array.from({length:count+1},(_,i)=>i/count);
  const frames=keys.map(t=>pose(name,t)),times=keys.map(t=>t*length);
  const tracks=layout.map(([n],i)=>new T.QuaternionKeyframeTrack(n+'.quaternion',times,frames.flatMap(f=>f.rot[i].toArray())));
  tracks.push(new T.VectorKeyframeTrack('Body.position',times,frames.flatMap(f=>f.pos)));
  return new T.AnimationClip(name,length,tracks);
 });
}
let geometry,animations;
export function createMagicBunny(){
 geometry??=buildGeometry();animations??=clips();
 const root=new T.Group();root.name='MagicBunny';
 const bones=layout.map(([name],i)=>{
  const bone=new T.Bone();bone.name=name;return bone;
 });
 bones.forEach((b,i)=>{
  const parent=layout[i][1];
  (parent<0?root:bones[parent]).add(b);
  b.position.copy(bind(i,pivot(i)));
  if(parent>=0)b.position.sub(bind(parent,pivot(parent))).applyAxisAngle(V(0,0,1),-rest(parent));
  b.rotation.z=rest(i);
 });
 const grip=new T.Group();grip.name='Grip';grip.position.set(.012,-.067,.013);grip.rotation.z=-1.052;bones[4].add(grip);
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,metalness:0,side:T.DoubleSide});
 material.name='Lilac clay';
 const mesh=new T.SkinnedMesh(geometry,material);mesh.name='BunnyClay';mesh.castShadow=true;mesh.userData.sharedPart=true;
 root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
 mesh.boundingSphere=new T.Sphere(V(0,1.23,0),3.35);
 return {root,mesh,bones,grip,clips:animations};
}


// Adapter for Three r160. The legacy body stays intact under the same player root.
// Preserve the original grip and animation targets for switching back.
export function fitMagicBunny(w,enabled){
 if(enabled&&!w.bunny){
  const rig=createMagicBunny(),mixer=new T.AnimationMixer(rig.root);
  rig.root.scale.setScalar(.765);
  rig.grip.scale.setScalar(.744);
  const actions=Object.fromEntries(rig.clips.map(c=>[c.name,mixer.clipAction(c)]));
  const previousMat=w.suitMat,previousVisibility=w.body.visible;
  let current=null,previous='',timer=0,queued='';
  function play(name,fade=.09){
    if(current)current.fadeOut(fade);
    const act=actions[name].reset();act.enabled=true;act.setEffectiveWeight(1);
    const loop=name==='Idle'||name==='Walk'||name==='Run';
    act.setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);act.clampWhenFinished=!loop;
    if(current&&current!==act)act.fadeIn(fade);
    act.play();current=act;previous=name;
  }
  function cue(name){
    if(!['Attack','Cast','Hit'].includes(name)||previous==='Down')return;
    if((name==='Hit'&&timer>0)||(name==='Attack'&&timer>0&&queued==='Cast'))return;
    queued=name;timer=name==='Attack'?.45:name==='Cast'?.73:.35;
    play(name,.045);current.setDuration(timer);
  }
  function tick(dt,dead,moving,running=false,jump=false){
    if(dead){timer=0;queued='';}
    const next=dead?'Down':timer>0?queued:jump?'Jump':moving?(running?'Run':'Walk'):'Idle';
    if(previous!==next)play(next,next==='Down'?.05:.106);
    mixer.update(dt);timer=Math.max(0,timer-dt);
  }
  function release(){
    mixer.stopAllAction();mixer.uncacheRoot(rig.root);
    if(w.light)w.grip.add(w.light);
    rig.root.removeFromParent();rig.mesh.skeleton.dispose();rig.mesh.material.dispose();
    w.suitMat=previousMat;w.body.visible=previousVisibility;delete w.bunny;
  }
  w.bunny={...rig,tick,cue,release,get action(){return previous;}};
  w.root.add(rig.root);w.body.visible=false;w.suitMat=rig.mesh.material;
  if(w.light)rig.grip.add(w.light);
  tick(0,false,false);
 }else if(!enabled&&w.bunny)w.bunny.release();
 return !!w.bunny;
}

const AO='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';
