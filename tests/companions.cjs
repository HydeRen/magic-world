'use strict';
// Keep the combat lane clear of the BPCC factory at x=88…98, z=16…32.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const DB=require('better-sqlite3');
const {run,join,db,start,stop,base}=require('./local-world.cjs');
const R=require('../combat.js'),C=require('../server/companions.js');

function simulate(cardId){
  const pets={mode:'active',active:cardId,pets:{[cardId]:{n:1,xp:70}},shards:0};
  const q={identityId:'owner',hp:50,maxHp:100,x:85,z:45,state:'alive',pets};
  const events=[],players=new Map([[q.identityId,q]]);
  const npcs=[6,4,8].map((d,i)=>({id:i+1,hostile:true,x:85+d,z:45,hp:200}));
  const pickups=new Map();
  const tick=C.create({players,npcs,pickups,legal:(p,t)=>p!==t&&t.hp>0,
    visible:it=>!it.taken,collect:(p,it)=>{it.taken=true;},
    strike:(p,t,n,r)=>{t.hp-=r.dmg;},power:()=>100,notify(){},emit:(p,e)=>events.push(e),roll:()=>0});
  return {q,npcs,pets,events,pickups,tick:t=>tick(q,t),players};
}
function unit(){
  assert.equal(R.deathLoss(9,20),0);
  for(let i=10;i<=20;i++)assert.equal(R.deathLoss(1000,i),10*i);
  for(const s of 'SHCD'){
    let prev=Infinity;
    for(const r of R.petRanks){
      const low=R.companion(s+r,0),high=R.companion(s+r,70);
      assert(low.interval<prev&&high.interval<low.interval&&low.power<high.power);
      assert.equal(low.reach,4);assert.equal(high.reach,8);prev=low.interval;
    }
    const {q,npcs,events,pets,tick}=simulate(s+'A');
    tick(1000);assert.equal(events[0].targetId,2);tick(1160);assert.equal(npcs[1].hp,200);
    tick(1400);assert.equal(pets.shards,9);
    if(s==='S')assert.equal(npcs[1].hp,104);
    if(s==='H')assert.equal(q.hp,56);
    if(s==='C')assert.equal(npcs.filter(o=>o.hp<200).length,3);
    if(s==='D'){
      assert.equal(C.absorb(q,8,1500),0);assert.equal(q.petShield,4);
      assert.equal(C.absorb(q,5,1510),1);
    }
    tick(2000);tick(2400);assert.equal(pets.shards,9);
    if(s==='D')assert.equal(C.absorb(q,10,7500),10);
  }
  for(const change of [
    a=>a.pets.mode='follow',a=>a.q.hp=0,a=>a.npcs[1].spawnSeq=2,
    a=>a.npcs[1].sleepUntil=2000,a=>a.q.x=55,a=>a.q.hall=true
  ]){
    const a=simulate('SA');a.tick(1000);change(a);a.tick(1500);assert.equal(a.npcs[1].hp,200);
  }
  const a=simulate('SA');a.pets.mode='passive';a.tick(1000);assert.equal(a.events.length,0);
  C.note(a.q,a.npcs[0],1100,true);a.tick(1250);a.tick(1800);assert.equal(a.npcs[0].hp,104);
  C.note(a.q,a.npcs[2],1850,false);a.tick(2400);a.tick(2850);assert.equal(a.npcs[2].hp,104);
  const loot=simulate('H4');loot.pets.mode='follow';
  loot.pickups.set('a',{id:'a',type:'coin',x:89,z:45});
  loot.pickups.set('b',{id:'death-01',type:'coin',x:86,z:45});
  loot.tick(1);loot.tick(900);assert(loot.pickups.get('a').taken&&!loot.pickups.get('b').taken);
  const e=loot.pets.pets.H4;
  for(let i=0;i<53;i++)C.walk(loot.q,2,1000+i*200);
  assert.equal(e.bond,1);
  // 奥莱改建后，检查新医院、培根店和西侧楼的实际墙体，保留旧空地的视线。
  assert(!R.sightBlocked(40,66,40,78));assert(R.sightBlocked(50,70,50,87));assert(R.sightBlocked(-48,42,-34,42));
  assert(!R.sightBlocked(-4,-60,4,-60));assert(!R.sightBlocked(-36,42,-34,42));
  for(const [x,z] of [[10,78.5],[-51,57],[-40,41],[0,-70],[-42,162],[132,82],[-175,-116],[136,108]]){
    const a=R.pushWalls({x,z},.55);assert(R.range(a,{x,z})>1);
    assert(R.range(a,R.pushWalls({...a},.55))<1e-6);
  }
  console.log('PASS: 52 cards, suit effects, walk, combat cancellation, passive priority, doors and walls');
}
run(async()=>{
  unit();
  const token=randomUUID(),other=randomUUID();
  await start();await join('card',token);await join('stage',other);await stop();
  const data=new DB(db);
  const st={pets:{SA:{n:1,xp:45,lock:true},D2:{n:2,xp:0}},active:'SA',food:3};
  data.prepare("UPDATE characters SET shield_until=0,pets_json=?,gold=1000,potions=3").run(JSON.stringify(st));
  data.prepare("UPDATE characters SET hp=1 WHERE class_id='stage'").run();
  const insert=data.prepare('INSERT INTO pickups(id,type,value,x,z,created_at) VALUES(?,?,?,?,?,?)');
  insert.run('shared','coin',11,95,45,Date.now());
  insert.run('red','potion',1,95,47,Date.now());
  insert.run('death-test','coin',50,93,46,Date.now());
  data.close();await start();
  const res=await fetch('http://'+base+'/flying-card.js?v=4');assert.equal(res.status,200);
  const a=await join('card',token),b=await join('stage',other);
  let state=a.character.pets;
  const action=async(action,extra={})=>{
    if(C.care[action])await wait(230);
    const msg={type:'petAction',action,cardId:'SA',expectedRevision:state.revision,requestId:randomUUID(),...extra};
    a.send(msg);const result=await a.take('petsResult',v=>v.requestId===msg.requestId);
    assert(result.ok,result.message);state=result.state;return msg;
  };
  assert.equal(state.mode,'passive');assert.equal(state.vsPlayers,false);
  await action('bath');await action('bath');assert.equal(state.pets.SA.bond,4);
  await action('play');await action('call');await action('pat');
  assert.equal(state.pets.SA.bond,10);
  const msg=await action('feed');a.send(msg);
  const replay=await a.take('petsResult',v=>v.requestId===msg.requestId);
  assert.equal(replay.state.food,2);assert.equal(state.pets.SA.bond,10);assert.equal(state.pets.SA.xp,60);
  await action('mode',{mode:'active',vsPlayers:false});
  a.move(90,45);b.move(90,47);
  await wait(2300);
  const loot=[...a.events,...b.events].filter(v=>v.type==='pickupResult'&&['shared','red','death-test'].includes(v.itemId));
  assert.deepEqual(loot.map(v=>v.itemId).sort(),['red','shared']);
  assert(!a.events.some(v=>v.type==='petLaunch'&&v.targetId===b.id));
  console.log('PASS: old save, care limits, replay, pickup race, public death coins excluded, PvP opt-in');
  await action('mode',{mode:'active',vsPlayers:true});
  await wait(1300);
  assert(!a.events.some(v=>v.type==='petLaunch'&&v.targetId===b.id),'peace protects players even if pet PvP is enabled');
  a.send({type:'squad',op:'mode',mode:'all'});
  await a.take('petLaunch',v=>v.targetId===b.id);
  const death=await b.take('death',v=>v.victimId===b.id);
  const balance=await b.take('deathBalance',v=>v.deathId===death.deathId);
  const original=1000+(b.events.some(v=>v.itemId==='shared'&&v.type==='pickupResult')?11:0);
  assert.equal(death.weaponId,'pet');assert.equal(balance.gold+death.lost,original);
  assert.equal(death.lost,Math.floor(original*.5));
  assert.equal(death.coins.reduce((a,c)=>a+c.value,0),death.lost);
  assert(death.coins.every(c=>c.id.startsWith('death-')&&c.expiresAt>Date.now()+42000));
  state=(await a.take('petsState',v=>v.state.assisted)).state;
  assert.equal(state.shards,9);
  await action('mode',{mode:'follow',vsPlayers:false});
  await wait(700);
  assert(!a.events.some(v=>v.type==='pickupResult'&&v.itemId.startsWith('death-')));
  const coin=death.coins[0];a.move(coin.x,coin.z);a.send({type:'pickup',itemId:coin.id});
  await a.take('pickupResult',v=>v.itemId===coin.id);
  const revive=await b.take('respawn',()=>true,12000);
  assert(revive.shieldUntil>Date.now()+26000);
  const resumed=await b.take('combat',v=>v.character.hp>1&&v.character.shieldUntil>0);
  assert.equal(resumed.character.gold,balance.gold);assert.equal(resumed.character.pets.active,'SA');
  assert(resumed.character.potions>=3);
  console.log('PASS: pet kill, exact death balance, manual recovery, revive, shield and pet retained');
  await stop();await start();
  const again=await join('card',token);
  assert.equal(again.character.pets.pets.SA.bond,10);assert.equal(again.character.pets.mode,'follow');
  assert.equal(again.character.pets.shards,9);
  console.log('PASS: persistent mode, friendship and first reward');
});
