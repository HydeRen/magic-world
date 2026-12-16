// 星夜 · 第 40 张牌。正式服与单文件预览共用，所有时间以揭牌为零点。
import * as T from 'three';
import {performer,dress} from '/wardrobe.js?v=11-skills';
import {birthdayHost} from '/art.js';
const TAU=Math.PI*2,{sin,cos,pow}=Math;
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
function ease(x){x=clamp(x);return x*x*(3-2*x)}
function random(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function surface(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function light(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function glint(c,x,y,r,color='#fff4bd'){
  c.fillStyle=color;c.beginPath();
  for(let j=0;j<8;j++){const a=j*Math.PI/4,s=j%2?r*.17:r;c.lineTo(x+cos(a)*s*.76,y+sin(a)*s)}
  c.closePath();c.fill();
}
function ring(c,r){
  c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
}
function line(c,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
// 一次生成渐变星云、银河和水面倒影，避免实时反射和大贴图下载。
function cosmos(aspect){
  const rand=random(4088),w=aspect>1?1440:820,h=aspect>1?900:1420;
  const sky=surface(w,h),c=sky.getContext('2d'),horizon=Math.floor(h*.526);
  const mist=surface(w>>1,horizon>>1),m=mist.getContext('2d'),data=m.createImageData(mist.width,mist.height);
  const grid=Float32Array.from({length:65536},rand);
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j);
    const at=(x,y)=>grid[(x&255)+(y&255)*256];
    return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
  }
  for(let j=0,k=0;j<mist.height;j++)for(let i=0;i<mist.width;i++){
    const x=i/mist.width,y=j/mist.height;
    const u=x*5.5,v=y*3+sin(x*6)*.4;
    let n=0;for(let f=1;f<=64;f*=2)n+=(noise(u*f,v*f)-.5)/pow(f,.72);
    const lane=y-.26-.34*sin(x*5.2+2.8)-.22*x+n*.31;
    const neb=pow(clamp(.52+n),2)*Math.exp(-lane*lane*9)*(.3+Math.abs(x-.5)*1.6);
    const band=pow(y,3.5)*(.76+.20*cos(x*13)+.33*n);
    const lilac=.5+.5*sin(10*x+2*y);
    data.data[k++]=6+10*y+neb*(38+55*lilac)+band*100;
    data.data[k++]=6+8*y+neb*40+band*58;
    data.data[k++]=25+32*y+neb*108+band*116;
    data.data[k++]=255;
  }
  m.putImageData(data,0,0);c.drawImage(mist,0,0,w,horizon);
  c.globalCompositeOperation='lighter';
  for(let i=0;i<4700;i++){
    const x=rand()*w,y=rand()*horizon,r=pow(rand(),10)*1.5+.35;
    c.globalAlpha=.16+rand()*.83;c.fillStyle=i%3?'#b8cdff':'#ffe2b5';
    c.fillRect(x,y,r,r);
    if(i%75===0){light(c,x,y,12,'#7671de99');glint(c,x,y,rand()*5+2)}
  }
  c.globalAlpha=1;
  light(c,w*.5,horizon,h*.43,'#db609161');
  light(c,w*.09,horizon,h*.36,'#204daa99');
  light(c,w*.83,horizon,h*.37,'#844cb66b');
  c.globalCompositeOperation='source-over';
  for(let j=0;j<h-horizon;j++){
    const d=j/(h-horizon),a=(rand()-.5)*d*w*.13;
    c.drawImage(sky,0,Math.max(0,horizon-1-Math.floor(j*.98)),w,1,-Math.abs(a),horizon+j,w+Math.abs(a)*2,1);
  }
  const grad=c.createLinearGradient(0,horizon,0,h);
  grad.addColorStop(0,'#100d37a1');grad.addColorStop(.16,'#100d36e0');grad.addColorStop(1,'#08091ae8');
  c.fillStyle=grad;c.fillRect(0,horizon,w,h-horizon);
  for(let i=0;i<650;i++){
    const d=rand(),x=rand()*w;
    c.fillStyle=i%2?'#6084ff28':'#f8baec23';c.fillRect(x,horizon+d*d*h*.45,1+rand()*d*24,1);
  }
  return sky;
}
function seal(){
  const canvas=surface(1536),c=canvas.getContext('2d');
  c.translate(768,768);
  light(c,0,0,765,'#624bd055');
  c.lineWidth=3;c.strokeStyle='#f1b268';c.shadowColor='#ff9633';c.shadowBlur=11;
  for(const r of [707,698,652,532,523,374,123,108])ring(c,r);
  c.lineWidth=1.6;c.strokeStyle='#ffdb94';
  for(let i=0;i<240;i++){
    c.rotate(TAU/240);
    line(c,0,658,0,i%6?668:692);
    if(i%6===0)glint(c,0,679,9);
  }
  c.shadowBlur=0;
  for(let i=0;i<12;i++){
    c.rotate(TAU/12);c.strokeStyle='#ffce8685';
    line(c,0,-518,449,259);line(c,0,-518,-449,259);
    c.beginPath();c.arc(0,-376,153,0,TAU);c.stroke();
    c.strokeStyle='#ffe4a2';c.save();c.translate(0,-590);ring(c,44);ring(c,50);
    c.fillStyle='#ffdb8f';c.textAlign='center';c.font='52px serif';c.fillText('♠♥♣♦'[i%4],0,16);c.restore();
    c.save();c.rotate(TAU/24);glint(c,0,-590,27);
    c.beginPath();c.moveTo(0,-648);c.lineTo(45,-590);c.lineTo(0,-535);c.lineTo(-45,-590);c.closePath();c.stroke();c.restore();
  }
  return canvas;
}
const serif='"Songti SC","STSong","Noto Serif CJK SC","SimSun",serif';
function lettering(){
  const paper=surface(1200,660),c=paper.getContext('2d');c.translate(600,0);c.textAlign='center';
  const grad=c.createLinearGradient(0,55,0,565);
  for(const [s,color] of [[0,'#ffcf73'],[.27,'#ffffdb'],[.52,'#ffcf70'],[.76,'#f5a755'],[1,'#fff0b8']])grad.addColorStop(s,color);
  c.shadowBlur=38;c.shadowColor='#ff9c3499';
  c.font='italic bold 440px Georgia,"Times New Roman",serif';
  c.lineWidth=3;c.strokeStyle='#fff1b9';c.fillStyle=grad;
  c.fillText('40',-12,380);c.strokeText('40',-12,380);
  c.save();c.translate(0,264);c.rotate(-.23);c.strokeStyle='#ffe8a4da';c.lineWidth=2;
  c.beginPath();c.ellipse(0,0,377,102,0,-.3,3.65);c.stroke();
  glint(c,356,34,29);glint(c,-332,47,17);c.restore();
  for(const side of [-1,1]){
    c.strokeStyle='#efc379';c.lineWidth=2;line(c,side*171,53,side*278,53);
    glint(c,side*289,53,11);glint(c,side*458,529,25);
  }
  c.fillStyle='#ffe5a7';c.font='48px serif';c.fillText('♠   ♥   ♣   ♦',0,68);
  c.font='bold 109px '+serif;
  c.fillStyle='#fff3cf';c.shadowBlur=15;c.shadowColor='#a03d4a';
  c.fillText('胖虎，生日快乐！',12,563);
  c.strokeStyle='#efc574';line(c,-245,610,-26,610);line(c,26,610,245,610);glint(c,0,610,15);
  return paper;
}
function cardBack(){
  const canvas=surface(400,590),c=canvas.getContext('2d');
  c.fillStyle='#130d39';c.strokeStyle='#f3c881';c.lineWidth=6;
  c.beginPath();c.roundRect(8,8,384,574,22);c.fill();c.stroke();c.lineWidth=2;c.strokeRect(22,22,356,546);
  c.translate(200,295);c.textAlign='center';c.fillStyle='#ffe2a3';
  for(let i=0;i<2;i++){
    c.font='54px Georgia';c.fillText('♠',-140,-205);glint(c,0,-185,32);line(c,-110,-185,-36,-185);line(c,110,-185,36,-185);c.rotate(Math.PI);
  }
  for(let i=0;i<12;i++){c.rotate(TAU/12);c.beginPath();c.ellipse(0,0,153,67,0,0,TAU);c.stroke()}
  c.fillStyle='#2b175c';c.beginPath();c.arc(0,0,81,0,TAU);c.fill();ring(c,81);glint(c,0,0,67);
  return canvas;
}


// 解析弹道使用统一时间。后台恢复时直接定位，不追发错过的焰火。
const palette=['#ffd27f','#ff79ab','#81dcff','#c896ff','#ffad56','#83ffdd'];
function shell(shape,seed,n){
  const rand=random(seed),points=[];
  if(shape==='40'||'♠♥♣♦'.includes(shape)){
    const c=surface(240,200).getContext('2d');
    c.fillStyle='white';c.font='bold 178px Georgia,serif';c.textAlign='center';c.fillText(shape,120,160);
    const data=c.getImageData(0,0,240,200).data;
    for(let y=0;y<200;y+=8)for(let x=0;x<240;x+=8){
      if(data[4*(y*240+x)+3]>120)points.push([(x-120)/107,(y-100)/107,1]);
    }
  }else for(let j=0;j<n;j++){
    const a=j*2.4,r=.34+rand()*.76;
    points.push([r*cos(a),r*sin(a),rand()]);
  }
  return points;
}
function pyrotechnics(small){
  const sparks=[],forms=new Map();
  const cues=[[-.05,.22,.25,0,'bloom'],[.13,.78,.245,1,'bloom'],[1.22,.12,.315,2,'bloom'],[1.4,.88,.32,3,'bloom']];
  const rand=random(1840);
  for(let i=0;i<44;i++)cues.push([3+i*1.23,(i%2?.8:.20)+.18*(rand()-.5),.145+rand()*.196,i%6,i%4?'bloom':'♠♥♣♦'[(i/4)%4]]);
  for(const s of [-1,1])cues.push([57,.5+s*.28,.2,0,'40'],[58.2,.5+s*.38,.32,2,'bloom'],[59.6,.5+s*.18,.21,0,'rain']);
  function add(t,x,y,k,shape,seed=1){sparks.push([t,x,y,k,shape,seed]);if(sparks.length>9)sparks.shift()}
  function paint(c,w,h,t,quiet,boom){
    const step=small?1:0;
    function show(at,u,v,k,shape,seed){
      const age=t-at;
      if(age<-.75||age>2.32)return;
      const x=w*u,y=h*v,rad=Math.min(w*.192,h*.244)*(shape==='bloom'?1:.84);
      c.save();c.globalCompositeOperation='lighter';
      const col=palette[k%6];c.strokeStyle=col;c.fillStyle=col;
      if(age<0){
        const pos=y+(h*.53-y)*pow(age/.75,2);
        c.lineWidth=1.4;line(c,x,pos,x+2,pos+19);glint(c,x,pos,6);
        c.restore();return;
      }
      const key=shape==='bloom'?shape+(seed%5):shape;
      if(!forms.has(key))forms.set(key,shell(shape,seed,step?67:112));
      const dirs=forms.get(key),bloom=shape==='bloom'||shape==='rain';
      const a=1-Math.exp(-age*3.1),b=1-Math.exp(-Math.max(0,age-.16)*3.1);
      const fall=(shape==='rain'?.35:.135)*rad*age*age;
      c.globalAlpha=1-ease(age/1.95);
      light(c,x,y,rad*1.2,col+'30');
      if(age<.24)light(c,x,y,rad*.52,'#fff1bb99');
      c.lineWidth=step?1:1.45;c.beginPath();
      for(const [dx,dy,f] of dirs){
        const px=x+dx*rad*a,py=y+dy*rad*a+fall*(.35+f);
        c.moveTo(px,py);
        c.lineTo(x+dx*rad*b,y+dy*rad*b+fall*(.35+f)*.77);
      }
      c.stroke();
      for(const [dx,dy,f] of dirs){
        const px=x+dx*rad*a,py=y+dy*rad*a+fall*(.35+f);
        c.globalAlpha=(.74+.26*sin(age*15+f*45))*(1-ease((age-.56)/1.75));
        c.fillStyle=col;c.fillRect(px-1.65,py-1.65,3.3,3.3);
        c.fillStyle='#fff7da';c.fillRect(px-.7,py-.7,1.4,1.4);
        if(bloom&&f>.68&&!step)glint(c,px,py,3+f*2,col);
        if(bloom&&age>.4){
          for(let i=1;i<=4;i++){c.globalAlpha*=.72;c.fillStyle=col;c.fillRect(px-dx*i*2.6,py-dy*i*2.6-i*age*3,1.7,1.7)}
        }
      }
      c.globalAlpha=(1-ease(age/1.8))*.28;
      for(let j=0;j<23;j++){const q=(j*17+seed)%23;c.fillStyle=col;c.fillRect(x+sin(j)*q,h*(.532+j*.005),3+q,1.1)}
      c.restore();
    }
    let count=0;
    const one=(cue,i)=>{
      const age=t-cue[0];
      if(age<-.75||age>2.32)return;
      if(!quiet&&age>=0&&age<.18)boom(cue[0]);
      if(quiet&&cue[4]==='bloom')return;
      if(count++<(small?5:8))show(...cue.slice(0,5),cue[5]??i+17);
    };
    sparks.forEach(one);cues.forEach(one);
    if(!quiet&&t>=59.6&&t<66){
      const age=t-59.6;
      c.save();c.globalCompositeOperation='lighter';c.strokeStyle='#ffc469';c.lineWidth=1.2;
      for(let i=0;i<(small?85:186);i++){
        const f=(i*.618)%1,k=clamp((age-1.75*(i*.753%1))/4.5);
        const y=h*(.03+.5*k*k),x=w*f+sin(i+age*2)*6;
        c.globalAlpha=sin(k*Math.PI)*.91;
        line(c,x,y,x+sin(i),y+3+k*14);glint(c,x,y+3+k*14,2.4);
      }
      c.restore();
    }
    if(t>64){const a=Math.floor((t-64)/6);one([65+a*6,a%2?.18:.82,.19,a%6,'bloom'],a+17)}
  }
  return {add,paint};
}

// 生日旋律与和弦由 Web Audio 合成。暂停、静音和跳转时取消待播放的音符。
let readyAudio;
// iOS 需要在玩家点击合演按钮时先解锁音频。
export function prepareStars(){
  try{
    readyAudio??=new (window.AudioContext||window.webkitAudioContext)();
    readyAudio.resume().catch(()=>{});
  }catch{}
}
function music(){
  let ctx=readyAudio,bus,noise,enabled=false,prev=-100,lastBoom=-100;
  readyAudio=null;
  const notes=[],beat=.72;
  const melody=[[67,.75],[67,.25],[69,1],[67,1],[72,1],[71,2],[67,.75],[67,.25],[69,1],[67,1],[74,1],[72,2],[67,.75],[67,.25],[79,1],[76,1],[72,1],[71,1],[69,1],[77,.75],[77,.25],[76,1],[72,1],[74,1],[72,2]];
  for(let verse=0;verse<2;verse++){
    let j=0;
    for(const [pitch,d] of melody){
      const t=(24*verse+j)*beat+.18;
      notes.push([t,pitch,.135,d*beat+1.16]);
      if(verse)notes.push([t,pitch+12,.036,1.2]);
      j+=d;
    }
    const chords=[[48,52,55],[43,50,59],[43,50,59],[48,52,55],[48,52,55],[41,48,57],[43,50,59],[48,52,55]];
    chords.forEach((ch,i)=>ch.forEach((p,k)=>notes.push([.18+(verse*24+1+i*3+k*.59)*beat,p,.057,2.6])));
  }
  for(let i=0;i<8;i++)notes.push([-9+i*.71,[60,64,67,72,76,79,84,88][i],.08,1.8]);
  for(let i=1;i<=3;i++)notes.push([-i,72,.09,.38]);
  function cancel(){
    if(bus){bus.disconnect();bus=null}
    if(ctx){bus=ctx.createGain();bus.gain.value=.46;bus.connect(ctx.destination)}
    prev=-100;lastBoom=-100;
  }
  function on(value,vol=1){
    enabled=value;
    try{
      if(enabled){
        ctx??=new (window.AudioContext||window.webkitAudioContext)();
        if(ctx.state!=='running')ctx.resume().catch(()=>{});
      }
      cancel();if(bus)bus.gain.value=.46*vol;
    }catch{enabled=false}
    return enabled;
  }
  function tone(p,v,d,start){
    for(const [ratio,gain] of [[1,1],[2.002,.22],[3.01,.066]]){
      const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=440*pow(2,(p-69)/12)*ratio;
      g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(v*gain,start+.009);
      g.gain.exponentialRampToValueAtTime(.0001,start+d);o.connect(g);g.connect(bus);o.start(start);o.stop(start+d+.01);
    }
  }
  function tick(t){
    if(!enabled||!bus||ctx.state!=='running'||document.hidden)return;
    if(t<prev-.16||t-prev>1)prev=t-.05;
    for(const [at,p,v,d] of notes)if(at>prev&&at<=t+.10)tone(p,v,d,ctx.currentTime+Math.max(0,at-t));
    prev=t+.10;
  }
  function boom(at){
    if(!enabled||!bus||ctx.state!=='running'||at<=lastBoom+.28)return;
    lastBoom=at;
    if(!noise){
      noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.85),ctx.sampleRate);
      const a=noise.getChannelData(0);for(let j=0;j<a.length;j++)a[j]=Math.random()*2-1;
    }
    const src=ctx.createBufferSource(),gain=ctx.createGain(),lp=ctx.createBiquadFilter(),t=ctx.currentTime;
    src.buffer=noise;lp.frequency.setValueAtTime(650,t);lp.frequency.exponentialRampToValueAtTime(85,t+.76);
    gain.gain.setValueAtTime(.3,t);gain.gain.exponentialRampToValueAtTime(.001,t+.77);
    src.connect(lp);lp.connect(gain);gain.connect(bus);src.start();
  }
  return {on,tick,boom,cancel,playing:()=>enabled&&ctx?.state==='running',close(){if(ctx)ctx.close().catch(()=>{})}};
}


// 控件在独立 Shadow DOM 内，避免继承游戏里的按钮样式。
const uiStyle=`
:host{all:initial;position:fixed;inset:0;display:block;z-index:2147483600;background:#090721;color:#ffedca;
 font:14px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif;user-select:none;touch-action:none}
*{box-sizing:border-box} [hidden]{display:none!important}
canvas{position:absolute;inset:0;width:100%!important;height:100%!important;pointer-events:none}
#fx{pointer-events:auto;touch-action:none;cursor:grab}
#fx:active{cursor:grabbing}
nav,header,footer,#tray{display:flex;align-items:center;gap:10px}
header{position:absolute;top:max(18px,env(safe-area-inset-top));left:3vw;right:3vw;justify-content:space-between;pointer-events:none}
header>*{pointer-events:auto}
header strong{font:600 16px "Songti SC",serif;letter-spacing:3px;text-shadow:0 1px 9px #050322}
header strong:before{content:'✧';display:inline-block;font-size:21px;margin-right:9px;color:#ffc978}
button,a,input{font:inherit;color:inherit;text-decoration:none;border:1px solid #eec98b7d;border-radius:28px;background:#100d2ad9;padding:10px 16px;cursor:pointer;white-space:nowrap}
button,a{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;transition:background .2s}
button:hover,a:hover{background:#41305a}button:active{transform:scale(.96)}
button:disabled{opacity:.66;cursor:default}
svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}
nav button{border-color:#e0d7ff47;background:#110c2899;font-size:13px;padding:8px 13px}
footer,#tray{position:absolute;bottom:max(22px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);justify-content:center}
footer button,#tray button{padding:12px 21px;font-weight:600;border-color:#eac7917a;box-shadow:0 6px 16px #0003,inset 0 1px #ffffff1c}
.primary{background:linear-gradient(135deg,#ffebbd,#efb870);color:#381d32;border-color:#ffeabd}
.primary:hover{background:#fff0c9}
#msg,#prompt{position:absolute;left:50%;width:max-content;max-width:90%;text-align:center;transform:translateX(-50%);text-shadow:0 1px 5px black}
#msg{bottom:calc(88px + env(safe-area-inset-bottom));font-size:14px;color:#fff6df;background:#110b2bb8;padding:4px 15px;border-radius:16px}
#prompt{bottom:19%;font-size:18px}
#tray{background:#100e2aeb;padding:8px;border-radius:34px}
input{width:min(45vw,310px);cursor:text;user-select:text;font-size:16px}
#photo{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:16px;background:#08051ae8}
#photo img{max-width:93vw;max-height:72vh;user-select:text;touch-action:auto;box-shadow:0 0 0 1px #bd9667}
#photo span{font-size:13px}
@media(max-width:660px),(max-height:480px){
 header{top:max(10px,env(safe-area-inset-top));left:12px;right:12px}
 header strong{font-size:14px;letter-spacing:1px}header strong:before{margin-right:5px;font-size:16px}
 nav,footer,#tray{gap:6px}
 nav button{font-size:12px;padding:6px 9px;min-height:36px}
 footer button,#tray button{font-size:13px;padding:10px 14px}
 footer{bottom:max(10px,env(safe-area-inset-bottom))}
 svg{width:16px;height:16px}
 #msg{font-size:12px;bottom:calc(60px + env(safe-area-inset-bottom))}
}
@media(max-width:470px){header strong{font-size:0}header strong:before{content:'✧  40';font:bold italic 21px Georgia}
footer button{flex-direction:column;gap:4px;border-radius:18px;padding:9px 14px;min-width:59px}
#msg{bottom:calc(84px + env(safe-area-inset-bottom))}
}
@media(max-width:365px){nav button{padding:6px 7px;gap:3px}header strong{display:none}header{justify-content:center}footer button{padding:8px 10px}}
`;
const icons={
 audio:'M3 10h4l5-5v14l-5-5H3z M16 9q3 3 0 6 M19 6q6 6 0 12',
 muted:'M3 10h4l5-5v14l-5-5H3z M16 10l5 5m0-5-5 5',
 replay:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
 fire:'M12 12v10 M12 2v4 M2 11h4 M18 11h4 M5 4l3 3 M16 7l3-3 M4 17l4-3 M16 14l4 3 M9 20l1-3 M14 17l1 3',
 heart:'M12 21 3 12C-2 4 8 1 12 7 16 1 26 4 21 12Z',
 photo:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 jump:'M12 19V3m-6 6 6-6 6 6M5 21h14',
 exit:'M10 5H4v14h6m0-7h11m-5-5 5 5-5 5',
 chat:'M3 4h18v13H9l-5 4V4 M8 10h8'
};
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>';
const button=(id,name,style='')=>'<button type="button" class="'+style+'" id="'+id+'">'+(icons[id]?icon(id):'')+name+'</button>';

export function starParty({renderer,offline=false,me,roster=[],start,now,canReveal=false,canReplay=false,
  send=()=>{},exit=()=>{},notes=[],sound=true,volume=1}){
  const host=document.createElement('section'),ui=host.attachShadow({mode:'open'});
  ui.innerHTML='<style>'+uiStyle+'</style><canvas id="fx"></canvas>'+
    '<header><strong>星空之境</strong><nav>'+button('audio','开启声音')+
    (offline||canReplay?button('replay','从头播放'):'')+(!offline?button('exit','回小岛'):'')+'</nav></header>'+
    '<footer>'+button('fire','放烟花','primary')+button('heart','送祝福')+button('photoBtn',icon('photo')+'合影')+
    button('jump','跳跃')+(!offline?button('chat','聊天'):'')+'</footer>'+
    '<div id="msg" hidden role="status"></div><div id="prompt" hidden>'+button('turn','揭开第 40 张牌','primary')+'</div>'+
    '<form id="tray" hidden><input maxlength="80" placeholder="发送到广场公聊" aria-label="广场公聊"><button type="submit">发送</button>'+button('cancel','取消')+'</form>'+
    '<div hidden id="photo"><img alt="星空合影"><span>手机可长按图片保存</span><nav><a download="胖虎四十岁-星空合影.png" class="primary">保存图片</a>'+button('back','继续庆祝')+'</nav></div>';
  const $=s=>ui.querySelector(s),fx=$('#fx'),c=fx.getContext('2d');
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.1,100),gl=renderer.domElement;
  const original=gl.parentNode,next=gl.nextSibling;
  $('footer').hidden=now()<start;
  const events=new AbortController(),listen=(obj,name,fn,opts={})=>obj.addEventListener(name,fn,{...opts,signal:events.signal});
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const low=matchMedia('(pointer:coarse)').matches||innerWidth<690;
  const musicBox=music(),skyFire=pyrotechnics(low),banner=lettering(),card=cardBack();
  const map=canvas=>{const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex};
  const carpet=new T.Mesh(new T.PlaneGeometry(15.6,15.6),new T.MeshBasicMaterial({
    map:map(seal()),transparent:true,opacity:.86,depthWrite:false,toneMapped:false}));
  carpet.rotation.x=-Math.PI/2;carpet.renderOrder=-3;scene.add(carpet);
  const pad=surface(128),pc=pad.getContext('2d');
  light(pc,64,64,64,'#ab81ffaf');light(pc,64,64,39,'#422342ca');
  const pads=new T.MeshBasicMaterial({map:map(pad),transparent:true,depthWrite:false,toneMapped:false});
  const disk=new T.PlaneGeometry(2.35,1.7);
  scene.add(new T.HemisphereLight(0xffeadc,0xc9bbff,1.92));
  for(const [x,y,z,col,strength] of [[4,6,4,0xffdbaf,2.42],[-4,4,-4,0xb1bfff,3.6]]){
    const sun=new T.DirectionalLight(col,strength);sun.position.set(x,y,z);scene.add(sun);
  }
  const people=new Map(),keys=new Set();
  const vector=new T.Vector3(),ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
  let W,H,D,aspect,zoom=1,azimuth=0,pitch=0,drag,disposed=false,photo=false,uitime=0,showAt=start,lastAt=-100;
  let lastMove=0,nextShow=0,quietUntil=0,live=!offline&&!canReplay;
  let armed=canReveal,expires=0;
  function pop(text,duration=2400){
    $('#msg').textContent=text;$('#msg').hidden=false;expires=performance.now()+duration;
  }
  function resize(){
    W=innerWidth;H=innerHeight;aspect=W/H;
    D=Math.min(devicePixelRatio||1,1.8,Math.sqrt((low?1000000:1950000)/(W*H)));
    fx.width=Math.round(W*D);fx.height=Math.round(H*D);
    renderer.setPixelRatio(D);renderer.setSize(W,H,false);
    cam.aspect=aspect;cam.updateProjectionMatrix();
    const wide=aspect>1;
    if(!scene.background||scene.background.userData.wide!==wide){
      scene.background?.dispose();scene.background=map(cosmos(aspect));scene.background.userData.wide=wide;
    }
  }
  function release(a){
    a.root.removeFromParent();
    if(a.w){(a.w.fashion||a.w.bunny)?.release();a.w.suitMat?.dispose()}
    if(a.tiger)a.tiger.host.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  }
  function cast(list){
    const lineup=list.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id),'en'));
    if(!lineup.some(d=>d.host))lineup.unshift({id:'mascot',name:'胖虎',mascot:true,host:true});
    for(const [id,a] of people)if(!lineup.some(d=>d.id===id)){release(a);people.delete(id)}
    const guests=lineup.filter(d=>!d.host),n=guests.length;
    for(const d of lineup){
      let a=people.get(d.id);
      if(!a){
        const root=new T.Group();scene.add(root);
        const halo=new T.Mesh(disk,pads);halo.rotation.x=-Math.PI/2;halo.renderOrder=-2;root.add(halo);
        a={root,id:d.id,name:d.name,host:d.host,jump:-5,face:0,placed:false};
        if(d.mascot){
          const b=birthdayHost();b.host.position.set(0,0,0);b.host.scale.setScalar(1.04);root.add(b.host);a.tiger=b;
        }else{
          const w=performer(0x7151b4,new T.Group(),false);
          dress(w,{...d,robeColor:d.color||0x7151b4});root.add(w.root);a.w=w;
        }
        people.set(d.id,a);
      }
      const j=guests.indexOf(d),side=j%2?1:-1,index=Math.floor(j/2);
      const back=n>8&&index>=4;
      const row=back?index-4:index;
      const pitchX=n>6?1.51:1.83;
      a.homeX=d.host?0:side*((back?2.95:2.03)+row*(back?1.77:pitchX));
      a.homeZ=d.host?1.52:(back?-2.65:1.12)-row*row*.16;
      a.rise=back?1.47:0;
      a.scale=d.host?1.14:n>8?.82:n>6?.87:.94;
      if(d.pose&&a.id!==me){a.x=d.pose.x;a.z=d.pose.z;a.free=true}
      if(!a.free){a.x=a.homeX;a.z=a.homeZ}
      if(!a.placed){a.root.position.set(a.x,a.free?0:a.rise,a.z);a.placed=true}
    }
  }
  function move(id,x,z,jump=false){
    const a=people.get(id);if(!a)return;
    const r=Math.max(1,Math.hypot(x,z)/6.45);
    a.x=x/r;a.z=z/r;a.free=true;
    if(jump)a.jump=performance.now()/1000;
  }
  function steer(x,z,jump=false){
    const a=people.get(me);if(!a)return;
    move(me,x,z,jump);send({action:'move',x:a.x,z:a.z,jump});
  }
  function jump(){
    const a=people.get(me);
    if(a&&performance.now()/1000-a.jump>.69)steer(a.x,a.z,true);
  }
  function updateCamera(){
    const distance=Math.max(18.15,(people.size>7?21:19.8)/aspect)*zoom;
    const el=(.30+pitch),lift=distance*(aspect<.83?.25:.255);
    cam.position.set(sin(azimuth)*distance,lift+distance*pitch,cos(azimuth)*distance);
    cam.lookAt(0,lift-distance*(el-.23),0);cam.updateMatrixWorld();
  }
  function project(x,y,z){
    vector.set(x,y,z).project(cam);
    return [(vector.x+1)*W*.5,(1-vector.y)*H*.5];
  }
  function pose(a,dt,s){
    const p=a.root.position,dx=a.x-p.x,dz=a.z-p.z,dist=Math.hypot(dx,dz),walk=dist>.065;
    const u=Math.min(1,dt*5.3/(dist||1));p.x+=dx*u;p.z+=dz*u;
    p.y+=((a.free?0:a.rise)-p.y)*Math.min(1,dt*6);
    const fly=clamp((s-a.jump)/.68),h=3.5*fly*(1-fly),model=a.w?.root||a.tiger.host;
    const ang=walk?Math.atan2(dx,dz):-p.x*.038;
    a.face+=Math.atan2(sin(ang-a.face),cos(ang-a.face))*Math.min(1,dt*9);
    model.rotation.y=a.face;model.position.y=h;
    a.root.scale.setScalar(a.scale);
    if(a.w){
      const w=a.w;
      (w.fashion||w.bunny)?.tick(dt,false,walk,false,h>.1);
      w.body.position.y=walk?.09*Math.abs(sin(9*s)):.025*sin(2*s+p.x);
      w.boots[0].position.z=.14+(walk?.16*sin(9*s):0);w.boots[1].position.z=.28-w.boots[0].position.z;
    }else{
      a.tiger.arm.rotation.z=-.55+.36*sin(s*3);
      a.tiger.body.position.y=.055*sin(s*2.4);
    }
  }

  const rand=random(945),stars=Array.from({length:100},()=>[rand(),rand()*.525,rand()*4+1]);
  const dots=Array.from({length:40},(_,i)=>i);
  function draw(t,s){
    c.setTransform(D,0,0,D,0,0);c.clearRect(0,0,W,H);
    const unit=Math.min(W,H),ty=H*(aspect<.83?.26:.232);
    for(const [x,y,r] of stars){
      c.globalAlpha=.48+.36*sin(s*1.55+x*300);glint(c,x*W,y*H,r);
    }
    c.globalAlpha=1;
    if(!reduced){
      const f=(s%7)/1.16;
      if(f<1){c.globalAlpha=sin(Math.PI*f);c.strokeStyle='#ffeadb9c';c.lineWidth=1;const x=W*(.84-f*.35),y=H*(.016+f*.21);
        line(c,x,y,x+W*.064,y-H*.038);glint(c,x,y,5);c.globalAlpha=1}
    }
    skyFire.paint(c,W,H,t,reduced,musicBox.boom);
    const gather=photo?0:t<0?ease((t+8)/4.6):1-ease(t/1.42);
    for(const i of dots){
      const a=TAU*i/40+s*.045+gather*3;
      const [x,y]=project(6.96*cos(a),.12+.07*sin(s+i),6.96*sin(a));
      const px=x+(W*.5+cos(a)*unit*.135-x)*gather,py=y+(ty+sin(a)*unit*.185-y)*gather;
      const b=(.9+.16*cos(s*2+i))*clamp(unit/720,.63,1.4);
      light(c,px,py,b*15,'#ff9324aa');glint(c,px,py,b*5.4);
    }
    if(t<0){
      const h=unit*.313*(1-.18*ease((t+1.2)/1.2)),w=h*.68;
      const roll=ease((t+1.1)/1.1);
      c.save();c.translate(W/2,ty+(1-ease((t+9)/3.7))*H*.36);
      c.scale(Math.max(.01,cos(roll*1.57)),1);
      c.globalAlpha=ease((t+9)/2.6);
      c.shadowBlur=26;c.shadowColor='#ffd37b';c.drawImage(card,-w/2,-h/2,w,h);
      if(t>-3.01){c.shadowBlur=5;c.fillStyle='#281450';c.beginPath();c.arc(0,0,h*.126,0,TAU);c.fill();c.fillStyle='#fff1b0';c.font='bold '+h*.145+'px Georgia';c.textAlign='center';c.fillText(Math.ceil(-t),0,h*.05)}
      c.restore();
      if(t<=-3.1){c.fillStyle='#ffe2ac';c.font='600 '+clamp(unit*.036,15,25)+'px '+serif;c.textAlign='center';
        c.fillText('四十盏灯，为你而亮',W*.5,ty+h*.607)}
      if(t<-8.6){c.fillStyle='rgba(4,3,16,'+clamp((-8.6-t)/1.4)+')';c.fillRect(0,0,W,H)}
    }else{
      const width=Math.min(W*.91,H*.72)*(reduced?1:.86+.14*ease(t/.64)),height=width*.55;
      c.save();c.translate(W*.5,ty);c.scale(reduced?1:.05+.95*ease(t/.43),1);
      c.drawImage(banner,-width*.5,-height*.5,width,height);c.restore();
      if(!reduced&&t<.5){light(c,W*.5,ty,unit*.4,'rgba(255,239,180,'+(.5-t)+')')}
    }
    c.textAlign='center';
    const names=[...people.values()].sort((a,b)=>b.root.position.z-a.root.position.z);
    const used=[];
    for(const a of names){
      const p=a.root.position,[x,y]=project(p.x,p.y+(a.tiger?3.61:3.12)*a.scale+(a.w?.root||a.tiger.host).position.y,p.z);
      const size=clamp(unit*.018,people.size>8?9:10,15);
      c.font='600 '+size+'px system-ui';const w=c.measureText(a.name).width+8;
      if(!a.host&&used.some(b=>Math.abs(b.x-x)<(w+b.w)*.5&&Math.abs(b.y-y)<size*1.3))continue;
      used.push({x,y,w});c.shadowBlur=5;c.shadowColor='#0b0826';c.lineWidth=3;c.strokeStyle='#18102abe';
      c.strokeText(a.name,x,y);c.fillStyle=a.host?'#ffe394':'#fff0ee';c.fillText(a.name,x,y);
    }
    c.shadowBlur=0;
    if(!photo&&performance.now()>expires&&t>5&&t<63&&notes.length){
      const note=notes[Math.floor((t-5)/58*notes.length)];
      if(note){c.font='500 '+clamp(unit*.025,13,20)+'px '+serif;c.fillStyle='#fff0d2';c.shadowBlur=7;c.shadowColor='#171027';
        if(H<560&&aspect>1)c.font="13px "+serif;
        c.fillText(note.name+'  ·  '+note.wish,W*.5,aspect<.83?H*.45:Math.min(H*.847,H-83),W*.78);c.shadowBlur=0}
    }
  }
  function frame(dt){
    if(disposed)return;
    const ms=performance.now(),s=ms/1000,t=(now()-showAt)/1000;
    const a=people.get(me);
    if(a&&keys.size&&ms>lastMove+85){
      const held=(k,v)=>keys.has(k)||keys.has(v)?1:0;
      const dx=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),dz=held('KeyS','ArrowDown')-held('KeyW','ArrowUp');
      const p=a.root.position;
      steer(p.x+(dx*cos(azimuth)+dz*sin(azimuth))*.58,p.z+(dz*cos(azimuth)-dx*sin(azimuth))*.58);lastMove=ms;
    }
    const poses=[];
    for(const a of people.values()){
      pose(a,dt,s);
      if(photo){
        const model=a.w?.root||a.tiger.host;
        poses.push([a.root,a.root.position.clone(),model,model.rotation.y,model.position.y]);
        a.root.position.set(a.homeX,a.rise,a.homeZ);model.rotation.y=-a.homeX*.038;model.position.y=0;
      }
    }
    updateCamera();renderer.render(scene,cam);
    musicBox.tick(t);draw(t,s);
    if(t>=0&&lastAt<0)armed=false;
    lastAt=t;
    $('#prompt').hidden=!(armed&&t<0&&t>-6.5);
    $('footer').hidden=t<0||!$('#tray').hidden;
    if(ms>expires)$('#msg').hidden=true;
    const on=musicBox.playing();
    if($('#audio').dataset.active!==String(on)){
      $('#audio').dataset.active=String(on);$('#audio').innerHTML=icon(on?'audio':'muted')+(on?'静音':'开启声音');
    }
    if(ms>=nextShow&&$('#fire').disabled){
      $('#fire').disabled=$('#heart').disabled=false;
    }
    if(photo){
      photo=false;
      for(const [root,p,model,ry,y] of poses){root.position.copy(p);model.rotation.y=ry;model.position.y=y}
      const flat=surface(fx.width,fx.height),ctx=flat.getContext('2d');
      ctx.drawImage(gl,0,0,flat.width,flat.height);ctx.drawImage(fx,0,0);
      $('#photo img').src=$('#photo a').href=flat.toDataURL('image/png');$('#photo').hidden=false;
    }
  }
  function signal(id,kind){
    const a=people.get(id);if(!a)return;
    const t=(now()-showAt)/1000;
    if(kind==='heart')pop(a.name+'  ♥  胖虎，生日快乐！');
    skyFire.add(t+.69,kind==='heart'?.78:.21,kind==='heart'?.28:.2,kind==='heart'?1:Math.floor(t+70)%6,kind==='heart'?'♥':'bloom',48);
    a.w?.fashion?.cue('Cast');
  }
  function releaseSpark(kind){
    if(performance.now()<nextShow)return;
    nextShow=performance.now()+3100;
    $('#fire').disabled=$('#heart').disabled=true;
    signal(me,kind);send({action:kind});
  }
  function close(){
    if(disposed)return;
    disposed=true;events.abort();musicBox.close();keys.clear();
    for(const a of people.values())release(a);
    scene.background.dispose();carpet.geometry.dispose();carpet.material.map.dispose();carpet.material.dispose();
    disk.dispose();pads.map.dispose();pads.dispose();
    if(original)original.insertBefore(gl,next?.parentNode===original?next:null);
    host.remove();exit();
  }
  $('#jump').onclick=jump;$('#turn').onclick=()=>send({action:'turn'});
  $('#audio').onclick=()=>musicBox.on(!musicBox.playing(),volume||1);
  $('#fire').onclick=()=>releaseSpark('fire');$('#heart').onclick=()=>releaseSpark('heart');
  $('#photoBtn').onclick=()=>{azimuth=0;pitch=0;zoom=1;photo=true};
  $('#back').onclick=()=>{$('#photo').hidden=true};
  if($('#exit'))$('#exit').onclick=close;
  if($('#replay'))$('#replay').onclick=()=>{
    $('footer').hidden=true;showAt=now()+10000;expires=0;musicBox.on(true,volume||1);azimuth=0;pitch=0;zoom=1;
    for(const a of people.values()){a.x=a.homeX;a.z=a.homeZ;a.free=false}
  };
  if($('#chat'))$('#chat').onclick=()=>{$('#tray').hidden=false;$('input').focus()};
  $('#cancel').onclick=()=>{$('#tray').hidden=true;$('input').blur()};
  $('#tray').onsubmit=e=>{
    e.preventDefault();const text=$('input').value.trim();if(text)send({action:'chat',text});
    $('input').value='';$('#cancel').click();
  };
  listen(window,'keydown',e=>{
    if(e.code==='Escape'){
      if(!$('#photo').hidden)$('#back').click();else if(!$('#tray').hidden)$('#cancel').click();else if(!offline)close();
    }
    if(ui.activeElement!==$('input')){
      if(e.code==='Space'&&ui.activeElement?.tagName!=='BUTTON'){e.preventDefault();jump()}
      if(/^(Arrow(Up|Down|Right|Left)|Key[WASD])$/.test(e.code)){e.preventDefault();keys.add(e.code)}
    }
    e.stopImmediatePropagation();
  },{capture:true});
  listen(window,'keyup',e=>{keys.delete(e.code);e.stopImmediatePropagation()},{capture:true});
  listen(window,'blur',()=>keys.clear());
  listen(window,'resize',resize);
  listen(fx,'pointerdown',e=>{
    ui.activeElement?.blur();
    fx.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,id:e.pointerId,azimuth,pitch};
  });
  listen(fx,'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    azimuth=drag.azimuth-dx*.006;pitch=clamp(drag.pitch+dy*.001,-.11,.18);
  });
  listen(fx,'pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9&&e.clientY>H*.49){
      ray.setFromCamera({x:e.clientX/W*2-1,y:1-e.clientY/H*2},cam);
      if(ray.ray.intersectPlane(plane,vector))steer(vector.x,vector.z);
    }
    drag=null;
  });
  listen(fx,'pointercancel',()=>drag=null);
  listen(fx,'wheel',e=>{e.stopPropagation();e.preventDefault();zoom=clamp(zoom+e.deltaY*.00065,.82,1.3)},{passive:false});
  listen(document,'visibilitychange',()=>{if(document.hidden)keys.clear()});
  cast(roster);resize();
  document.body.appendChild(host);ui.insertBefore(gl,fx);
  if(sound&&!offline)musicBox.on(true,volume);
  if(offline)pop('点击地面移动，拖动转视角',4400);
  return {frame,close,cast,pop,move,signal,
    reveal(at){if(live){showAt=at;armed=false}},
    get live(){return live}
  };
}
