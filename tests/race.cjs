'use strict';
const assert=require('node:assert/strict');
const DB=require('better-sqlite3');
const Race=require('../server/race.js');
const db=new DB(':memory:');
db.exec('CREATE TABLE characters(identity_id TEXT PRIMARY KEY, name TEXT, gold INTEGER)');
let now=1000000;
function player(id,gold){
  const p={identityId:id,name:'车手'+id,hp:100,state:'alive',x:0,z:108,gold,ws:{}};
  db.prepare('INSERT INTO characters VALUES(?,?,?)').run(id,p.name,gold);
  return p;
}
const a=player('A',4000),b=player('B',4000),c=player('C',50);
const saved=p=>db.prepare('SELECT gold FROM characters WHERE identity_id=?').get(p.identityId).gold;
const context={db,save:p=>db.prepare('UPDATE characters SET gold=? WHERE identity_id=?').run(p.gold,p.identityId),
  clock:()=>now,send:(ws,msg)=>{ws[msg.type]=msg;},combat(){},prepare(){},eligible:()=>true};
let game=Race.create(context);
const act=(p,action,params={})=>game.handle(p,{kind:'audi',race:p.ws.raceFrame?.race,action,...params});
const frame=p=>p.ws.raceFrame;
const car=p=>frame(p).riders[frame(p).me];
function tick(ms){
  now+=ms;game.tick();
}
function duel(){
  act(a,'create');act(b,'join');act(a,'ready',{ready:true});
  assert(!a.racing&&!b.racing);
  act(b,'ready',{ready:true});assert(a.racing&&b.racing);
  assert.equal(frame(a).start,now+3000);assert.equal(frame(a).race,frame(b).race);
}
act(c,'create');assert(c.ws.raceError);
act(c,'practice');assert(c.racing);
const start=frame(c).start;
for(let i=0;i<25;i++){act(c,'drive',{gas:1,steer:0});tick(100);}
assert.equal(car(c).s,0);
tick(500);
for(let i=0;i<50;i++){act(c,'drive',{gas:1,steer:-.09});tick(100);}
assert.equal(car(c).passed,1);
act(c,'reset');assert.equal(car(c).freeze,now+3000);
const s=car(c).s;
for(let i=0;i<30;i++){act(c,'drive',{gas:1,steer:0});tick(100);}
assert.equal(car(c).s,s);
for(let i=0;i<1800&&c.racing;i++){act(c,'drive',{gas:1,steer:-.09});tick(100);}
assert.equal(c.ws.raceEnd.passed,36);assert.equal(c.gold,50);
assert(c.ws.raceEnd.total>=115000&&c.ws.raceEnd.total<160000);
act(c,'board');const ranks=c.ws.raceBoard.lists;
assert.equal(ranks[0].length,1);assert.equal(ranks[1].length,1);assert.equal(ranks[2].length,0);
console.log('PASS: free practice, countdown, 36 sequential gates, reset penalty and both time records',c.ws.raceEnd.total);
duel();
assert.equal(saved(a),3000);assert.equal(saved(b),3000);
act(a,'ready',{ready:true});assert.equal(saved(a),3000);
tick(3000);
let compared=false;
for(let i=0;i<1800&&a.racing;i++){
  act(a,'drive',{gas:1,steer:-.09});act(b,'drive',{gas:.85,steer:-.08});tick(100);
  if(frame(a).gap!=null){
    assert.equal(frame(a).gap,-frame(b).gap);
    compared=true;
  }
}
assert(compared);assert(a.ws.raceEnd.win);assert.equal(a.gold,5000);assert.equal(b.gold,3000);
assert.equal(saved(a),5000);assert.equal(saved(b),3000);
act(c,'board');assert.equal(c.ws.raceBoard.lists[2][0].value,1);
console.log('PASS: 2-player finish and one 2000 payout');
duel();game.detach(b);tick(19000);game.resume(b);assert(b.racing&&a.racing);act(a,'quit');act(a,'quit');
assert.equal(saved(a),4000);assert.equal(saved(b),4000);
duel();game.detach(b);tick(20100);
assert.equal(saved(a),5000);assert.equal(saved(b),3000);
b.racing=false;
duel();tick(303050);assert(a.ws.raceEnd.draw);
assert.equal(saved(a),5000);assert.equal(saved(b),3000);
duel();tick(3000);act(b,'drive',{gas:1,steer:0});tick(400);tick(300000);
assert.equal(saved(a),4000);assert.equal(saved(b),4000);
duel();tick(3000);
for(let i=0;i<10&&!car(a).bump;i++){
  for(const p of [a,b])act(p,'drive',{gas:1,steer:frame(p).me===0?1:-1});
  tick(100);
}
assert(car(a).bump>0&&car(a).bump===car(b).bump);
assert.equal(car(a).passed,0);assert.equal(car(b).passed,0);
console.log('PASS: converging race cars register the same impact on both clients');
game=Race.create(context);game=Race.create(context);
assert.equal(saved(a),4000);assert.equal(saved(b),4000);
console.log('PASS: quit, rejoin, disconnect forfeit, timeout, draw and restart refunds once');
const v={id:1,x:0,z:0,rot:0},w={id:2,x:0,z:9,rot:Math.PI,driver:'b'};
const target={x:0,z:9,ws:{}},from={x:0,z:14,rot:0,ws:{}};
assert(Race.traffic(v,from,[v,w],new Map([['b',target]]),context.send,now));
assert(from.z<w.z&&from.ws.carBump&&target.ws.carBump);
assert(!Race.contact(from,w));assert(!Race.contact({x:4,z:9,rot:0},w));
console.log('PASS: public cars cannot drive through each other, both drivers receive contact');
db.close();
