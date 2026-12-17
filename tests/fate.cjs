'use strict';
const assert=require('node:assert/strict'),DB=require('better-sqlite3');
const Fate=require('../server/fate'),Glory=require('../server/glory');
const {libs,grant,draw,cards}=require('../server/fate-cards');
const {Run,rooms}=require('../server/fate-fight');
async function main(){
  const db=new DB(':memory:');
  db.exec("CREATE TABLE characters(identity_id TEXT PRIMARY KEY,name TEXT);INSERT INTO characters VALUES('solo','魔术师');CREATE TABLE race_records(player TEXT,total INTEGER)");
  const events=[],p={identityId:'solo',state:'alive',hp:180,maxHp:263,x:125,z:-122,gold:9999,potions:7,glory:Glory.read(),classId:'card',level:10};
  let time=1e8;
  const io={db,players:new Map(),send:(_,m)=>events.push(m),now:()=>time,save(){},refresh(){},sync(){},clean(){},eligible:()=>true,
    enter(p,id){p.encoreHome={x:p.x,z:p.z,hp:p.hp,potions:p.potions,maxHp:p.maxHp};Object.assign(p,{hall:true,room:id,x:0,z:0,hp:p.maxHp})},
    leave(p){Object.assign(p,p.encoreHome,{hall:false,room:'world'});delete p.encoreHome},armor:()=>66,power:()=>40,absorb:(_,d)=>d};
  const ctrl=Fate.create(io);const lib=await libs;await Promise.resolve();
  const doIt=(action,index)=>ctrl.handle(p,{id:p.fate?.id,rev:p.fate?.rev,action,index});
  const pass=()=>{
    const r=p.fate;
    if(r.phase==='event')return doIt('choose',['devil','shop','elite'].includes(r.kind)?1:0);
    if(r.phase==='draft')return doIt('choose',0);
    // Fast fixture: eliminate all already spawned units. Actual combat is tested in fate-live.
    for(const n of r.units){n.hp=0;r.killed(n)}
    time+=250;ctrl.tick(time);
  };
  doIt('start');
  while(p.fate.clear<5)pass();
  assert.equal(p.glory.stamps,3);
  assert(p.fate.hand.some(id=>cards.find(c=>c.id===id).tier>=2));
  const rev=p.fate.rev;
  time+=16000;ctrl.tick(time);assert(p.fate.rev>rev);
  while(p.fate.phase!=='fight')pass();
  p.hp=0;ctrl.tick(++time);
  assert(!p.fate);assert.equal(p.glory.stamps,3);assert.equal(p.potions,7);
  for(let w=1;w<=20;w++){
    doIt('start');let limit=5000;
    while(p.fate&&limit-->0)pass();
    assert(limit>0);assert.equal(p.glory.stamps,3+w*30);
    assert.equal(p.glory.fateWins,w);assert.equal(p.glory.wins,0);assert.equal(p.hp,180);assert.equal(p.maxHp,263);
    events.length=0;
  }
  doIt('board');assert.equal(events.at(-1).rows[0].floor,20);assert.equal(events.at(-1).rows.length,1);
  const closet=Glory.create({...io,combat(){},fullDeck:()=>false});
  closet.handle(p,{action:'list'});
  for(const id of ['destiny','wheel','prism','miracle'])assert(events.at(-1).owned.includes(id));
  console.log('PASS 20 complete fixtures, cumulative banks, death after 5, auto-pick, ranking and four permanent rewards');
  db.close();
  // Simulate hazards, combat procs and timeouts with the production Run class.
  const unitIO={...io,inside:()=>true,hit(){},evade(){},state(){},refresh(){},end(){},clean(){},bank(){},pay:()=>true};
  const hero=()=>({identityId:'f',classId:'stage',hp:328,maxHp:328,x:0,z:0,level:10,encoreHome:{maxHp:328}});
  const make=()=>new Run(lib,hero(),'fixed',99,unitIO);
  const combat=make();combat.next();combat.tick(time+=250);
  const victim=combat.alive()[0];victim.hp=victim.maxHp=5000;
  grant(combat,'power');grant(combat,'fast');grant(combat,'big');
  assert.equal(combat.rate,1.5);assert.equal(combat.power,1.4);
  grant(combat,'poison');grant(combat,'fire');grant(combat,'ice');grant(combat,'double');
  combat.proc(victim,{weaponId:'cards'},50);
  assert(victim.hp<5000&&victim.chill>combat.at);
  const prev=victim.hp;victim.status.tick(1);assert(victim.hp<prev);
  grant(combat,'immortal');grant(combat,'revive');
  combat.hurt(victim,10000);assert.equal(combat.p.hp,1);
  combat.hurt(victim,10000);assert.equal(combat.p.hp,1);
  combat.at+=3300;combat.hurt(victim,10000);assert.equal(combat.p.hp,164);
  combat.at+=3300;combat.hurt(victim,10000);assert.equal(combat.p.hp,0);
  const repeat=make();repeat.next();repeat.tick(repeat.until);assert.equal(repeat.phase,'done');
  for(const kind of Object.keys(rooms)){
    const instance=make();
    instance.events[1]=kind;
    instance.next();assert.equal(instance.phase,'event');
    instance.tick(instance.until);
    assert.equal(instance.phase,'draft');
    assert(!instance.b.deal);assert(!instance.b.gold);
  }
  console.log('PASS periodic damage, double benefit, revive priority, timers and safe event defaults');
  const kinds=new Set();
  for(let seed=0;seed<300;seed++){
    const run=new Run(lib,p,'s',seed,io);
    const n=Object.keys(run.events).length;assert(n>=2&&n<=4);
    for(const [floor,k] of Object.entries(run.events)){kinds.add(k);assert.notEqual(floor%5,0)}
    for(let i=0;i<19;i++){
      const ids=draw(run,i%5===4?2:0);
      assert.equal(new Set(ids).size,3);
      for(const id of ids)assert((run.b[id]||0)<cards.find(c=>c.id===id).max);
      grant(run,ids[i%3]);
      assert(run.cd>=.4&&run.rate<=2.2&&run.taken>=.55);
    }
    p.maxHp=p.hp=263;
  }
  assert.equal(kinds.size,Object.keys(rooms).length);
  console.log('PASS 300 seeds, 5700 draws, event placement, unique cards, stack limits');
}
main().catch(e=>{console.error(e);process.exitCode=1});
