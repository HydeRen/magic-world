// Only the local-world helper's isolated, temporary DB and localhost child process.
'use strict';
const assert=require('node:assert/strict'),DB=require('better-sqlite3');
const {randomUUID}=require('node:crypto');
const {run,join,start,stop,db}=require('./local-world.cjs');
const ranks=require('../combat.js').petRanks;
const token=randomUUID(),other=randomUUID();
const catalog=['ember','tide','grove','storm','wolf','sun','petal','fox','jade','pilot','count','luna','sakura','ace'];
const suits={count:'S',luna:'C',sakura:'HD',ace:'SHCD'};
const gear={owned:['hat-star','robe-heart','wand-moon'],hatId:'hat-star',robeId:'robe-heart',wandId:'wand-moon',fashionId:'ace'};
const cards={};
for(const s of 'SHCD')for(const r of ranks)cards[s+r]={n:2};
async function seed(missing,gold=140000,x=-15,full=false){
  await stop();
  const sql=new DB(db),pets={...cards};
  for(const k of missing)delete pets[k];
  if(full)sql.prepare("UPDATE characters SET gear_json=?,body='doll',name='魔法小兔',special_skill=CASE WHEN class_id='stage' THEN 'taunt,aforce' ELSE '' END").run(JSON.stringify(gear));
  sql.prepare("UPDATE characters SET x=?,z=63,gold=?,pets_json=? WHERE class_id='stage'").run(x,gold,JSON.stringify({pets}));
  sql.close();await start();return join('stage',token);
}
function state(){
  const sql=new DB(db,{readonly:true});
  const row=sql.prepare("SELECT * FROM characters WHERE class_id='stage'").get();sql.close();
  return {gold:row.gold,gear:JSON.parse(row.gear_json),pets:JSON.parse(row.pets_json).pets};
}
function send(c,id,type='buyFashion'){c.send({type,fashionId:id,price:0,owned:true,magicBunny:true});}
async function error(c,id,type){
  send(c,id,type);return (await c.take('error',m=>m.code==='fashion')).message;
}
run(async()=>{
  delete process.env.MAGIC_BUNNY_ID;
  await start();await join('stage',token);await join('card',other);
  let a=await seed([],140000,0,true);
  assert.equal(a.character.fashionId,'');assert(a.character.magicBunny);assert(!('body' in a.character));
  const b=await join('card',other);
  assert(!b.character.magicBunny);assert.equal(b.character.name,a.character.name);
  assert.match(await error(a,'ember'),/服饰店/);
  assert.match(await error(a,'ace','setFashion'),/先购买/);
  for(const bad of ['magic-bunny','bunny','__proto__',null,['ace']])assert.match(await error(a,bad),/没有/);
  a=await seed([],9999);assert.match(await error(a,'ember'),/差 1 金/);assert.equal(state().gold,9999);
  for(const s of 'SHCD'){
    a=await seed([s+'A']);
    a.send({type:'getGear'});const list=(await a.take('gearState')).fashions;
    assert.deepEqual(list.map(i=>i.id),catalog);
    for(const it of list){
      assert.equal(it.price,10000);assert.equal(it.owned,false);
      assert.equal(it.requirements.map(r=>r.suit).join(''),suits[it.id]||'');
      for(const r of it.requirements){assert.equal(r.count,r.suit===s?12:13);assert.equal(r.total,13);}
      if(suits[it.id]?.includes(s))assert.match(await error(a,it.id),/先集齐/);
    }
    assert.equal(state().gold,140000);
  }
  console.log('PASS: same name, multi-skill, invalid IDs, distance, ownership, funds, 51/52 and both suits');
  a=await seed(Object.keys(cards),100000);
  for(const id of catalog.slice(0,10)){
    send(a,id);await a.take('fashionResult',m=>m.fashionId===id&&m.purchased);
  }
  assert.equal(state().gold,0);
  a=await seed([],40000);
  for(const id of catalog.slice(10)){
    send(a,id);send(a,id);
    await a.take('fashionResult',m=>m.fashionId===id&&m.purchased);
    await a.take('error',m=>m.code==='fashion'&&m.message.includes('已拥有'));
  }
  const saved=state();
  assert.equal(saved.gold,0);assert.deepEqual(saved.gear.fashionOwned,catalog);
  assert.equal(saved.gear.fashionId,'');
  assert.equal(Object.keys(saved.pets).length,52);
  assert(Object.values(saved.pets).every(p=>p.n===2));
  send(a,'ace','setFashion');await a.take('fashionResult',m=>!m.purchased);
  assert.equal(state().gear.fashionId,'ace');
  a=await seed(Object.keys(cards),0,0);
  assert.equal(a.character.fashionId,'ace');assert(a.character.magicBunny);
  assert.equal(a.character.wandId,'wand-moon');assert.equal(a.character.robeId,'robe-heart');
  send(a,'','setFashion');await a.take('fashionResult',m=>!m.purchased);
  assert.equal(state().gear.fashionId,'');assert.deepEqual(state().gear.fashionOwned,catalog);
  await stop();await start();a=await join('stage',token);
  assert.equal(a.character.fashionId,'');assert(a.character.magicBunny);
  send(a,'sakura','setFashion');await a.take('fashionResult',m=>!m.purchased);
  await stop();
  const extra=new DB(db);
  extra.prepare("UPDATE characters SET special_skill='taunt' WHERE class_id='card'").run();
  extra.close();
  await start();assert(!(await join('stage',token)).character.magicBunny);
  assert(!(await join('card',other)).character.magicBunny);await stop();
  process.env.MAGIC_BUNNY_ID=a.id;
  await start();assert((await join('stage',token)).character.magicBunny);
  assert(!(await join('card',other)).character.magicBunny);
  console.log('PASS: unique taunt lookup and explicit private ID when ambiguous');
  console.log('PASS: 10 ordinary + 4 gated, no double charge/card loss, durable ownership, free wear/restore');
});
