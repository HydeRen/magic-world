'use strict';
const assert=require('node:assert/strict');
const DB=require('better-sqlite3');
const {create,deal,sprint}=require('../server/stack');
const db=new DB(':memory:');
let clock=1000;
const api=create({db,send:(ws,m)=>{ws.last=m},now:()=>clock,drivenCar:p=>p.driving});
const user=id=>({ws:{},player:{state:'alive',identityId:id,hp:15,name:'玩家'+id,x:-5,z:47,gold:200}});
const a=user('a'),b=user('b');
function ask(s,action,more={}){
  s.ws.last=null;
  api.handle(s,{request:1,action,...more});
  return s.ws.last;
}
for(let n=0;n<40;n++){
  const q=sprint();
  assert.equal(new Set(q.map(v=>v.card)).size,52);
  assert(q.every(v=>v.options.includes(v.card)&&new Set(v.options).size===3));
  for(const mode of ['MONTE','CUPS']){
    const {plan:p,answer}=deal(mode,n,n%3);
    let pos=mode==='CUPS'?p.slot:p.faces[0]===p.faces[1]||!p.faces[0]?p.first:!p.faces[1]?2-p.first:1;
    assert.equal(p.moves.filter(m=>!m.feint).length,4+Math.min(n>>1,4));
    for(const m of p.moves)if(!m.feint)pos=m.a===pos?m.b:m.b===pos?m.a:pos;
    assert.equal(pos,answer);
  }
}
for(const m of ['MONTE','CUPS']){
  const {id}=ask(a,'start',{mode:m});
  const other=ask(b,'start',{mode:m});
  assert.notEqual(id,other.id);
  assert(ask(a,'pick',{id,pick:0,round:0}).error);
  clock+=10000;
  assert(ask(b,'pick',{id,pick:1,round:0}).error);
  for(let i=0;i<10;i++){
    const msg={id,pick:a.stack.deal.answer,round:i,score:500};
    assert.equal(ask(a,'pick',msg).score,i+1);
    assert(ask(a,'pick',msg).error);
    clock+=9000;
  }
  assert.equal(ask(b,'board').boards[m][0].value,10);
  ask(a,'leave');
  assert(!a.stack);
}
function complete(ms,errors){
  clock+=1000;
  const {id,questions}=ask(a,'start',{mode:'SPRINT'});
  const picks=questions.map((q,i)=>(q.options.indexOf(q.card)+(i<errors?1:0))%3);
  clock+=ms;
  const r=ask(a,'finish',{id,picks});
  assert(ask(a,'finish',{id,picks}).error);
  return r;
}
assert(complete(500,0).error);
assert(complete(90001,0).error);
assert(complete(40000,3).error);
assert(complete(42000,2).best);
assert(!complete(70000,0).best);
assert(complete(30001,0).best);
assert.equal(ask(b,'board').boards.SPRINT[0].value,30001);
assert.equal(a.player.gold,200);
for(const patch of [{x:22},{hp:0},{hall:true},{star:{}},{driving:true},{room:'theater'}]){
  const u=user('x');Object.assign(u.player,patch);
  assert(ask(u,'start',{mode:'CUPS'}).error);
}
db.close();console.log('PASS 40 decks / 80 sleights and swaps / server time, session isolation, best scores and location');
