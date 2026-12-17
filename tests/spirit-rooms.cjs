'use strict';
const {run,join,start}=require('./local-world.cjs'),assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
run(async()=>{
  await start();
  const p=await join('mentalist','room-test');
  const mine=s=>s.spirits.some(sp=>sp.ownerId===p.id);
  async function transfer(enter){
    if(enter){p.move(-36.6,42.5);await wait(150)}
    p.send({type:'door',room:'theater',enter});
    await p.take('session',s=>s.character.room===(enter?'theater':'world'));
    p.events.length=0;
  }
  p.skill('summon');await p.take('spirits',mine);
  await transfer(true);
  const inRoom=await p.take('spirits',mine);
  assert(Math.abs(inRoom.spirits[0].x)<4);
  const witness=await join('stage','spectator');
  await witness.take('spirits',s=>!mine(s));
  await transfer(false);await p.take('spirits',mine);
  await witness.take('spirits',mine);
  p.send({type:'recall'});await p.take('recallDone');p.events.length=0;
  await p.take('spirits',s=>!mine(s));
  await transfer(true);
  await wait(670);p.skill('summon');
  await p.take('spirits',mine);await transfer(false);await p.take('spirits',mine);
  console.log('PASS solo theater, isolation, transfer both directions, recall and fresh summon');
});
