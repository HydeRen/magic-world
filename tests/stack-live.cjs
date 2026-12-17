'use strict';
const {run,start,stop,join,base,db}=require('./local-world.cjs');
const {setTimeout:wait}=require('node:timers/promises');
const assert=require('node:assert/strict');
const DB=require('better-sqlite3');
run(async()=>{
  await start();
  for(const f of ['stack-machine.js','stack-ui.js','stack-deck.js','stack.css','stack/cabinet.glb','stack/back.png','stack/cup.png']){
    const resp=await fetch('http://'+base+'/'+f);
    assert(resp.ok&& (await resp.arrayBuffer()).byteLength>50);
  }
  let seq=0;
  function ask(c,action,params={}){
    const request=++seq;
    c.send({type:'stack',request,action,...params});
    return c.take('stack',m=>m.request===request);
  }
  const a=await join('mentalist','stack-user-a'),b=await join('stage','stack-user-b');
  assert((await ask(a,'start',{mode:'CUPS'})).error);
  a.move(-4,46);b.move(-6,47);
  const [cup,monte]=await Promise.all([ask(a,'start',{mode:'CUPS'}),ask(b,'start',{mode:'MONTE'})]);
  assert(cup.plan&&monte.plan);
  let target=cup.plan.slot;
  for(const {a,b,feint} of cup.plan.moves)if(!feint)target=a===target?b:b===target?a:target;
  const pick={id:cup.id,pick:target,round:0,score:99};
  assert((await ask(a,'pick',pick)).error);
  await wait(3300);
  assert((await ask(b,'pick',pick)).error);
  assert.equal((await ask(a,'pick',pick)).score,1);
  assert((await ask(a,'pick',pick)).error);
  assert.equal((await ask(b,'board')).boards.CUPS[0].value,1);
  const r=await ask(b,'start',{mode:'SPRINT'});
  assert.equal(r.questions.length,52);
  const correct=r.questions.map(q=>q.options.indexOf(q.card));
  assert((await ask(b,'finish',{id:r.id,picks:correct})).error);
  await stop();await start();
  const c=await join('mentalist','stack-user-a');
  c.move(-4,46);
  const saved=await ask(c,'board');
  assert.equal(saved.boards.CUPS[0].value,1);
  const d=new DB(db,{readonly:true});
  assert.equal(d.prepare('SELECT count(*) AS n FROM stack_bests').get().n,1);
  d.close();
  console.log('PASS local world: two players, three ranked modes, static files, score isolation, restart');
});
