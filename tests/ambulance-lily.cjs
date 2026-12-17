'use strict';
// 救护车持久化 + Lily/Lucy 接力追车 + GTA 抢车协议回归（只连临时服）
const assert=require('node:assert/strict');
const {run,join,start,stop,db}=require('./local-world.cjs');
const DB=require('better-sqlite3');
const {setTimeout:wait}=require('node:timers/promises');
async function waitFor(fn, timeout=25000, label='condition'){
  for(let t=0;t<timeout;t+=100){ const v=await fn(); if(v)return v; await wait(100); }
  throw Error('timeout waiting '+label);
}
run(async()=>{
  await start();
  const token='amb-'+Date.now();
  const c=await join('card',token);
  // 走到救护车旁上车
  for(let i=0;i<8;i++){ c.move(48,70.5); await wait(60); }
  await wait(300);
  c.send({type:'ride',carId:'ambulance'});
  let ev=await c.take('car',m=>m.cars?.find(x=>x.id==='ambulance')?.driver===c.id,3000);
  const amb=()=>ev.cars.find(x=>x.id==='ambulance');
  assert(amb().driver===c.id,'boarded ambulance');
  // 开到(60,80)后下车（服务器会持久化车辆位置）
  for(let i=0;i<10;i++){ c.send({type:'move',x:60,z:80,rot:Math.PI/2,y:0,driving:true}); await wait(60); }
  await wait(200);
  c.send({type:'ride'});
  ev=await c.take('car',m=>{const a=m.cars?.find(x=>x.id==='ambulance');return a&&!a.driver&&Math.hypot(a.x-60,a.z-80)<2;},3000);
  assert(Math.hypot(ev.cars.find(x=>x.id==='ambulance').x-60,ev.cars.find(x=>x.id==='ambulance').z-80)<2,'ambulance stays where abandoned');
  // 护士开始追/步行，最终上车并开回原位
  let sawCar=false, sawNpc=false, sawSay=false;
  const deadline=Date.now()+22000;
  let home=false;
  const seen=new Set();
  while(Date.now()<deadline && !home){
    for(const m of c.events){
      if(seen.has(m))continue; seen.add(m);
      if(m.type==='car'){ const a=m.cars?.find(x=>x.id==='ambulance'); if(a?.driver?.startsWith('npc:'))sawCar=true; if(a&&!a.driver&&Math.hypot(a.x-50,a.z-70.5)<1.5&&sawCar)home=true; }
      if(m.type==='npcSay')sawSay=true;
    }
    c.events.length=0;
    if((c.npcs||[]).some(n=>n.nurse&&(n.inCar||n.ambState)))sawNpc=true;
    await wait(150);
  }
  assert(sawNpc||sawSay||sawCar,'nurse AI engaged');
  assert(home,'nurse drove ambulance home');
  // 持久化表
  const data=new DB(db);
  const row=data.prepare('SELECT * FROM vehicle_state WHERE id=?').get('ambulance');
  assert(row && Math.hypot(row.x-50,row.z-70.5)<1.5,'vehicle_state persisted at home');
  data.close();
  console.log('PASS: ambulance stays abandoned, nurse chases & returns home, vehicle_state persisted');
});
