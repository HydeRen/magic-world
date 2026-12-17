'use strict';
const assert=require('node:assert/strict'),DB=require('better-sqlite3');
const {run,join,start,stop,db}=require('./local-world.cjs');
const wait=require('node:timers/promises').setTimeout;
run(async()=>{
  await start();await join('stage','fate-test');await join('mentalist','fate-side');await stop();
  const data=new DB(db),gear=['hat-heart','robe-heart','wand-heart'];
  data.prepare('UPDATE characters SET x=125,z=-122,level=10,xp=910,hp=150,gold=4000,potions=7,gear_json=?').run(JSON.stringify({
    owned:gear,hatId:gear[0],robeId:gear[1],wandId:gear[2],glory:{stamps:15,plus:5}}));
  await start();
  const lookup=data.prepare('SELECT x,z,room,gold,hp,potions,gear_json FROM characters WHERE identity_id=?');
  let p=await join('stage','fate-test'),other=await join('mentalist','fate-side');
  const cmd=(s,action,index)=>p.send({type:'fate',id:s?.id,rev:s?.rev,action,index});
  cmd(null,'start');
  const s=await p.take('fateState',s=>s.phase==='fight');
  assert.equal(s.floor,1);assert.equal(s.potions,3);
  other.send({type:'encore',action:'solo'});
  const side=await other.take('encoreState',m=>m.phase==='fight');
  assert.notEqual(s.id,side.id);
  await wait(1400);
  assert(p.npcs.length&&p.npcs.every(q=>q.id.startsWith(s.id)&&q.tint&&q.name.includes('Lv.1')));
  assert(other.npcs.length&&other.npcs.every(q=>q.id.startsWith(side.id)));
  other.send({type:'encore',action:'leave',id:side.id});await other.take('encoreEnd');
  console.log('PASS isolated simultaneous modes');
  let draft;
  for(let i=0;i<370;i++){
    draft=p.events.find(e=>e.type==='fateState'&&e.phase==='draft');
    if(draft)break;
    const t=p.npcs?.find(n=>n.hp);
    if(t){
      const angle=Math.atan2(t.x,t.z);
      p.send({type:'move',hall:true,encore:s.id,x:0,y:0,z:0,rot:angle});
      p.cast(t.id,angle);
      if(i%9===0)p.skill('dove',t.id,angle);
      if(i%9===4)p.skill('snowfall',t.id,angle);
    }
    if(i===90)p.send({type:'potion'});
    await wait(195);
  }
  assert(draft);assert.equal(new Set(draft.cards.map(c=>c.id)).size,3);
  assert.equal(lookup.get(p.id).potions,7);
  cmd(draft,'roll');cmd(draft,'roll');
  const fresh=await p.take('fateState',m=>m.phase==='draft'&&m.rev>draft.rev);
  await wait(200);assert.equal(lookup.get(p.id).gold,3000);
  p.ws.terminate();await wait(300);
  p=await join('stage','fate-test');
  const resumed=await p.take('fateState',m=>m.id===s.id);
  assert.deepEqual(resumed.cards,fresh.cards);
  cmd(fresh,'choose',1);cmd(fresh,'choose',0);
  const second=await p.take('fateState',m=>m.floor===2);
  assert(second.buffs.some(v=>v[0]===fresh.cards[1].name));
  assert.equal(second.buffs.length,fresh.cards[1].id==='small'?4:1);
  cmd(second,'quit');const done=await p.take('fateEnd');
  assert.equal(done.clear,1);assert.equal(done.bank,0);
  const saved=lookup.get(p.id);assert.equal(saved.room,'world');assert.equal(saved.potions,7);assert.equal(saved.x,125);
  assert.equal(saved.hp,150);assert.equal(saved.gold,3000);assert.equal(JSON.parse(saved.gear_json).glory.stamps,15);
  assert.equal(data.prepare('SELECT floor FROM fate_records WHERE player=?').get(p.id).floor,1);
  console.log('PASS live combat, payment/replay, reconnect, single pick, quit, original save');
  data.close();
});
