'use strict';
// Exercise the same Web Audio synthesis in Node with an in-memory speaker.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'), vm=require('node:vm'), R=require('../combat.js');
const source=readFileSync(require.resolve('../sounds.js'),'utf8');
const storage=new Map();
function setup(supported=true){
  const samples=[],levels=[],loops=[],controls={},param=()=>({value:0,setTargetAtTime(v){this.value=v;}});
  const el=()=>({events:{},addEventListener(name,f){this.events[name]=f;},getAttribute(){},setAttribute(){},matches(){return false;}});
  const document={...el(),hidden:false,getElementById:id=>controls[id]??=el()};
  let t=0,ctx;
  class Context{
    constructor(){ctx=this;this.currentTime=0;this.state='running';this.sampleRate=44100;}
    createGain(){return {gain:param(),connect(){},disconnect(){}};}
    createDynamicsCompressor(){return {connect(){},threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};}
    createBuffer(n,len){const arr=new Float32Array(len);return {getChannelData:()=>arr};}
    createBufferSource(){
      return {context:this,playbackRate:param(),connect(target){this.target=target;},disconnect(){},
        start(){if(this.loop){loops.push(this);return;}levels.push(this.target.gain.value);samples.push(this.buffer.getChannelData(0));this.onended();},
        stop(){assert(!this.stopped);this.stopped=true;this.onended();}};
    }
  }
  const window={AudioContext:supported?Context:undefined};
  vm.runInNewContext(source,{window,document,performance:{now:()=>t},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const click=()=>document.events.click({isTrusted:true,target:{closest:()=>el()},detail:1});
  return {samples,levels,loops,controls,document,click,sfx:window.MagicSounds,advance:()=>{t+=300;},ctx:()=>ctx};
}
const {samples,levels,controls,document,click,sfx,advance,ctx}=setup();
sfx.play('hurt');assert.equal(samples.length,0);
click();assert.equal(samples.length,1);
function check(fn){
  const n=samples.length;advance();fn();assert.equal(samples.length,n+1);
  const a=samples[n];assert(a.every(Number.isFinite));assert(a.some(x=>Math.abs(x)>.01));
  return a;
}
check(()=>{for(let n=0;n<5;n++)sfx.walk(.5,false);});
assert.equal(levels.at(-1),0.74/2);
check(()=>{for(let n=0;n<6;n++)sfx.walk(.5,true);});
assert.equal(levels.at(-1),0.94/2);
const jump=check(()=>sfx.play('jump')), land=check(()=>sfx.play('land'));
assert(jump.length>land.length && jump.length<44100*.3);
assert.equal(check(()=>sfx.play('jump')),jump);
for(const id of ['abJump','btnJump']){
  const count=samples.length;advance();
  const b={id,getAttribute(){},matches(){return true;}};
  const e={isTrusted:true,target:{closest:()=>b},button:0,detail:1};
  document.events.pointerdown(e);document.events.click(e);
  assert.equal(count,samples.length);
}
const sounds=new Set();
for(const item of Object.values(R.skills).flat())sounds.add(check(()=>sfx.skill(item.id)));
assert.equal(sounds.size,Object.values(R.skills).flat().length);
for(const fx of Object.keys(R.effects))check(()=>sfx.cast(fx));
for(const id of ['hurt','hit','dodge','critical','coin','heal','taunt','aforce','muscle'])check(()=>sfx.play(id));
const hurt=check(()=>sfx.play('hurt'));
assert.equal(check(()=>sfx.play('hurt')),hurt);
const n=samples.length;
sfx.play('hurt');sfx.cast('heart',0);sfx.walk(5,true);
ctx().state='suspended';advance();sfx.play('hurt');ctx().state='running';
document.hidden=true;advance();sfx.play('hurt');document.hidden=false;
controls.soundToggle.events.click();advance();sfx.play('hurt');sfx.play('jump');sfx.play('land');click();
assert.equal(samples.length,n);
const next=setup();
next.click();assert.equal(next.samples.length,0);
next.controls.soundVolume.value=42;next.controls.soundVolume.events.input();
next.sfx.play('hit');assert.equal(next.samples.length,1);
assert.equal(setup().controls.soundVolume.value,42);
const silent=setup(false);silent.click();silent.sfx.skill('dove');assert.equal(silent.samples.length,0);
console.log('PASS: UI, jump, landing, footsteps, 12 skills, 9 projectiles, strikes and hurt, caching, mute, volume and audio fallback');
// A race uses one continuous voice. The next match reuses the same sample.
const car=setup();
car.sfx.engine(0);assert.equal(car.samples.length,0);
car.click();car.sfx.engine(0);
const idle=car.loops[0],basePitch=idle.playbackRate.value;
assert(idle.buffer.getChannelData(0).every(Number.isFinite));
assert(idle.buffer.getChannelData(0).some(v=>Math.abs(v)>.1));
for(let i=0;i<300;i++)car.sfx.engine(19,1);
assert.equal(car.loops.length,1);assert(idle.playbackRate.value>basePitch*2);
car.sfx.engine(0);assert.equal(idle.playbackRate.value,basePitch);
car.controls.soundToggle.events.click();assert(idle.stopped);
car.sfx.engine(12);assert.equal(car.loops.length,1);
car.controls.soundToggle.events.click();car.sfx.engine(-5,-1);
assert.equal(car.loops[1].buffer,idle.buffer);
car.document.hidden=true;car.document.events.visibilitychange();assert(car.loops[1].stopped);
car.document.hidden=false;car.document.events.visibilitychange();car.sfx.engine(10);
car.sfx.stopEngine();car.sfx.stopEngine();assert(car.loops[2].stopped);
car.sfx.engine(0);car.controls.soundVolume.value=0;car.controls.soundVolume.events.input();
assert(car.loops[3].stopped);
silent.sfx.engine(19,1);silent.sfx.stopEngine();assert.equal(silent.loops.length,0);
console.log('PASS: idle, acceleration, coast, reverse, one loop, mute, visibility, stop, buffer reuse, unsupported browser');
