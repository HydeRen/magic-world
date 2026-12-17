'use strict';
const {run,join,start}=require('./local-world.cjs');
const {setTimeout:wait}=require('node:timers/promises');
function assert(c,m){ if(!c) throw new Error('ASSERT FAIL: '+m); console.log('OK',m); }
function thiefPos(path,speed,at){
  const pts=path,lens=[]; let total=0;
  for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];const l=Math.hypot(b[0]-a[0],b[1]-a[1]);lens.push(l);total+=l;}
  let d=((at||0)/1000*speed)%total; if(d<0)d+=total;
  for(let i=0;i<pts.length;i++){
    if(d<=lens[i]||i===pts.length-1){const a=pts[i],b=pts[(i+1)%pts.length],k=lens[i]?Math.min(1,d/lens[i]):0;return {x:a[0]+(b[0]-a[0])*k,z:a[1]+(b[1]-a[1])*k};}
    d-=lens[i];
  }
  return {x:pts[0][0],z:pts[0][1]};
}
const JACK=[[-14,8],[10,8],[12,20],[2,30],[-12,28],[-16,18]];
run(async()=>{
  await start();
  const c=await join('card','manchester-test-token');
  assert(c.character.room==='world' && c.character.gold===50,'new character in world with 50 gold');
  // 距离大屏太远不能登机
  c.move(0,28); await wait(120);
  c.send({type:'manchesterTravel',to:'manchester'});
  const e1=await c.take('error',m=>m.code==='manchester');
  assert(/首都机场/.test(e1.message),'reject flight when away from airport board');
  // 走到机场国际出发大屏后飞往曼彻斯特
  c.move(7,-139.5); await wait(150);
  c.send({type:'manchesterTravel',to:'manchester'});
  const s1=await c.take('session',m=>m.status==='alive'&&m.character.room==='manchester');
  assert(s1.character.x===0 && s1.character.z===-4,'arrive at Manchester airport spawn');
  // 边界夹紧
  c.send({type:'move',x:200,y:0,z:-200,rot:0,hall:true,moving:false}); await wait(120);
  c.send({type:'manchesterTravel',to:'train'});
  const e2=await c.take('error',m=>m.code==='manchester');
  assert(/火车站/.test(e2.message),'train travel rejected when not on platform');
  // 站台火车交互（下一站建设中提示）
  c.send({type:'move',x:17.2,y:0,z:8,rot:0,hall:true,moving:false}); await wait(120);
  c.send({type:'manchesterTravel',to:'train'});
  const n1=await c.take('notice',m=>/建设中/.test(m.text||''));
  assert(/下一站/.test(n1.text),'train interaction replies placeholder notice');
  // 被小偷摸走金币 → 追回 → 冷却生效
  let p=thiefPos(JACK,1.35,Date.now());
  c.send({type:'move',x:p.x,y:0,z:p.z,rot:0,hall:true,moving:false});
  const rob=await c.take('manchesterRob',()=>true,4500);
  const lost=rob.amount;
  assert(rob.thiefId==='thief-jack'&&lost>=1&&lost<=20, `thief steals 1%-5% capped (lost ${lost})`);
  // 站在原地不动不会自动追回
  await wait(900);
  const stayed=c.events.find(m=>m.type==='manchesterRecover');
  assert(!stayed,'standing still does not auto-recover');
  await wait(900);
  p=thiefPos(JACK,1.35,Date.now());
  c.send({type:'move',x:p.x,y:0,z:p.z,rot:0,hall:true,moving:false});
  const rec=await c.take('manchesterRecover',m=>m.amount===lost,4000);
  assert(rec.amount===lost,'recover stolen gold by catching thief');
  await wait(200);
  // 追回后 30 分钟冷却内不应再次被偷
  p=thiefPos(JACK,1.35,Date.now());
  c.send({type:'move',x:p.x,y:0,z:p.z,rot:0,hall:true,moving:false});
  await wait(450);
  const again=c.events.find(m=>m.type==='manchesterRob');
  assert(!again,'30-minute cooldown prevents immediate re-steal');
  // 返回首都机场
  c.send({type:'move',x:8,y:0,z:-10.5,rot:0,hall:true,moving:false}); await wait(120);
  c.send({type:'manchesterTravel',to:'world'});
  const s2=await c.take('session',m=>m.status==='alive'&&m.character.room==='world');
  assert(s2.character.x===-5 && s2.character.z===-152,'fly back arrives at Capital Airport');
});
