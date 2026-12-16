'use strict';
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const DB=require('better-sqlite3');
const C=require('../server/companions.js');
const {run,join,db,start,stop}=require('./local-world.cjs');
function simulate(){
  // Reproducible distribution, independent of elapsed time or wall clock.
  let seed=314159;
  function roll(){
    seed=Math.imul(1664525,seed)+1013904223>>>0;
    return Math.floor(100*seed/4294967296);
  }
  const st={food:4};
  for(let i=0;i<29;i++)assert(!C.rollCandy(st,()=>1));
  assert.equal(st.food,4);
  assert(C.rollCandy(st,()=>99));
  assert.equal(st.food,5);assert.equal(st.candyDry,0);
  assert(C.rollCandy(st,()=>0));assert.equal(st.food,6);
  for(let r=1;r<100;r++)assert(!C.rollCandy({food:0},()=>r));
  for(const kills of [30,45,60]){
    let sum=0,typical=0;
    const runs=100000;
    for(let i=0;i<runs;i++){
      const player={food:0};
      for(let k=0;k<kills;k++)C.rollCandy(player,roll);
      sum+=player.food;
      if(player.food===1||player.food===2)typical++;
      assert(player.food>=Math.floor(kills/30));
    }
    console.log(kills+' kills: mean '+(sum/runs).toFixed(3)+', 1 or 2: '+(100*typical/runs).toFixed(2)+'%');
    assert(typical/runs>.80);
  }
  const e={bond:97},player={pets:{active:'D2',pets:{D2:e},revision:0}};
  C.bond(e,'pat',1000);C.bond(e,'pat',2000);C.bond(e,'feed',3000);
  assert.equal(e.bond,99);
  e.walk=99;
  C.walk(player,2,3000);
  assert(C.walk(player,2,3200));
  assert.equal(e.bond,100);
  C.bond(e,'bath',3500);
  assert.equal(e.bond,100);
  assert(!C.walk(player,2,3800));
}
simulate();
if(!process.argv.includes('--simulate'))run(async()=>{
  const token=randomUUID();
  await start();
  const old=await join('stage',token);await stop();
  const sql=new DB(db);
  sql.prepare('UPDATE characters SET pets_json=?,shield_until=0 WHERE identity_id=?')
    .run(JSON.stringify({food:9,boxes:2,first:true,dry:5,candyDry:29}),old.id);
  sql.close();await start();
  const p=await join('stage',token);
  assert.equal(p.character.pets.candyDry,29);
  await wait(300);
  for(let i=0;i<8;i++){
    const n=p.npcs.find(v=>v.id==='rabbit-0');assert(n);
    p.move(n.x,n.z+14);p.cast(n.id,Math.PI);
    const hit=await p.take('strike',v=>v.targetId===n.id);
    if(hit.hp<=0)break;
    await wait(280);
  }
  const {state}=await p.take('petsState',v=>v.state.boxes===3);
  assert.equal(state.food,10);assert.equal(state.candyDry,0);assert.equal(state.dry,0);
  await p.take('notice',v=>v.text.includes('星糖 +1')&&v.text.includes('红牌盒 +1'));
  await stop();await start();
  const again=await join('stage',token);
  assert.equal(again.character.pets.food,10);assert.equal(again.character.pets.candyDry,0);
  console.log('PASS: saved pity, actual kill, both drops, combined notice, restart and inventory');
});
