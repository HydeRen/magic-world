'use strict';
// Offline model. No network, database, or accelerated clocks in the game server.
// Reuses the live floor, spawn, cards, healing, damage and boss code. Player input,
// aiming uptime, dodge decisions, pet travel, multi-target skills and draft picks are approximated.
const {Run}=require('../server/fate-fight'),{Rules:R,libs,byId}=require('../server/fate-cards');
const Battle=require('../server/battle');
function test(lib,job,seed,avoid,gear=true){
  const rng=new lib.Rng(seed+3300),chance=()=>rng.next();
  const cls=R.classes[job],maxHp=Math.round(cls.hp*R.levelHpMul(10))+(gear?100:0),raw=R.power(cls,10,gear?19:0);
  const p={x:0,z:0,hp:maxHp,maxHp,level:10,classId:job,encoreHome:{maxHp}};
  let at=0,cd=0,pet=0,sp=0,shots=0,choice=0,pot=0;
  const timers={},petStats=R.companion('SA',99999),taken=[],dur=[];
  const io={now:()=>0,refresh(){},state(){},sync(){},hit(){},clean(){},end(){},bank(){},pay:()=>true,
    evade(){},armor:()=>R.armorFor(10,gear?9:0),power:()=>raw,absorb:(_,d)=>d,
    inside:(_,x,z,r)=>chance()>Math.min(.98,avoid-(r>3?.08:0))};
  const run=new Run(lib,p,'test',seed,io);
  run.next();
  function hit(n,id,scale=1){
    if(!n?.hp)return;
    const rec={dmg:raw*scale,weaponId:id,pet:id==='pet',forced:p.force&&id===R.basic.id,flipBoost:p.flip>at};
    if(rec.forced)p.force=false;
    let {dmg}=Battle.rollHit(p,n,rec,at,n.armor,n=>Math.floor(chance()*n));
    dmg=run.strike(n,rec,dmg).dmg;
    const dealt=Math.min(n.hp,dmg);n.hp-=dealt;
    if(job==='mentalist'&&id===R.basic.id)n.vulnerableUntil=at+3000;
    run.proc(n,rec,dealt);
  }
  for(let k=0;k<18000&&run.phase!=='done';k++){
    if(run.phase!=='fight'){
      if(run.phase==='event'){run.event(run.kind==='spring'&&p.hp<p.maxHp*.4?0:1);if(run.phase==='event')run.event(0);continue}
      const score=run.hand.map(id=>(['power','armor','fast','heal','leech','five','fire','shield','revive','immortal','double','life','dodge','mirror','crit'].includes(id)?1.7:0)+byId[id].tier*.7+chance()*4);
      const index=score.indexOf(Math.max(...score));taken.push(run.hand[index]);
      at+=4500;choice++;run.at=at;run.act({action:'choose',index,id:run.id,rev:run.rev});continue;
    }
    at+=250;run.tick(at);
    if(run.phase!=='fight'){dur.push(run.time);continue}
    const list=run.alive().sort((a,b)=>a.hp-b.hp),n=list[0];if(!n)continue;
    if(p.hp<maxHp*.47&&run.potions&&at>pot&&avoid>0){pot=at+2000;run.potions--;p.hp=Math.min(p.maxHp,p.hp+Math.round(p.maxHp*.4))}
    if(at>=cd&&chance()<(avoid===0?1:.68)){
      cd=Math.max(at-145,cd)+R.attackMs(cls)/run.rate;hit(n,R.basic.id);shots++;
    }
    if(gear&&at>=pet&&chance()<.66){pet=at+petStats.interval/run.petRate;hit(n,'pet',petStats.power*(chance()<petStats.chance/100?2:1))}
    if(!avoid)continue;
    if(job==='mentalist'&&at>=sp){sp=at+1500;hit(n,'spirit',.9)}
    for(const sk of R.skills[job]){
      if(at<timers[sk.id]||chance()>.12||sk.id==='summon')continue;
      if(sk.id==='suggestion'&&p.hp>p.maxHp*.72)continue;
      timers[sk.id]=at+sk.cd*run.cd;
      if(sk.id==='suggestion')p.hp=Math.min(p.maxHp,p.hp+Math.round(p.maxHp*.18));
      if(sk.id==='foretell')p.foretold=true;
      if(sk.id==='doubleFlip')p.flip=at+4000;
      if(sk.id==='forced')p.force=true;
      if(sk.id==='ribbon')n.ribbonUntil=at+4000;
      if(sk.id==='dove')hit(n,sk.id,2.1);
      if(['fan','snowfall','bonfire'].includes(sk.id)){
        const victims=list.filter(q=>q===n||R.range(n,q)<4&&chance()<.55);
        for(const t of victims)hit(t,sk.id,sk.id==='bonfire'?1.3:R.factors[sk.id]);
      }
      break;
    }
  }
  return {level:run.clear,time:at/1000,hp:p.hp,taken,dur};
}
async function summary(count,levels){
  const lib=await libs;
  for(const avoid of levels)for(const job of ['card','stage','mentalist']){
    const games=Array.from({length:count},(_,i)=>test(lib,job,i*109+45,avoid));
    const wins=games.filter(g=>g.level===20);
    const mean=(a,f)=>Math.round(a.reduce((s,g)=>s+f(g),0)/a.length)||0;
    console.log(avoid,job,[5,10,15,20].map(n=>Math.round(100*games.filter(g=>g.level>=n).length/count)).join('/'),'winSec',mean(wins,g=>g.time),'avg',mean(games,g=>g.level));
  }
}
if(require.main===module)summary(+(process.argv[2]||100),process.argv.slice(3).length?process.argv.slice(3).map(Number):[0,.72,.84,.93]).catch(e=>{console.error(e);process.exitCode=1});
module.exports={test};
