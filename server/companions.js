'use strict';
const R=require('../combat.js');
const {randomInt}=require('node:crypto');
const modes=['active','passive','follow'];
const care=R.petCare;
// Only called once per eligible participant. Independent of the box roll and its pity counter.
const candyLimit=30;
function rollCandy(st,roll=()=>randomInt(100)){
  st.candyDry=(st.candyDry||0)+1;
  if(st.candyDry<candyLimit && roll()!==0)return false;
  st.candyDry=0;
  st.food++;
  return true;
}
function bond(entry,action,at){
  const [value,seconds]=care[action];
  entry.careAt=at;
  if(!value || entry.bond>=100)return;
  entry.gains??={};
  if(at<(entry.gains[action]||0))return;
  entry.gains[action]=at+seconds*1000;
  entry.bond=Math.min(100,(entry.bond||0)+value);
}
function absorb(p,dmg,at){
  if(!(p.petShieldUntil>at && p.petShield>0))return dmg;
  const used=Math.min(p.petShield,dmg);
  p.petShield-=used;
  return dmg-used;
}
function reset(p){
  p.petFocus=p.petAttack=p.petFetch=p.petCounter=p.petAssist=null;
}
function note(p,t,at,counter){
  if(!p.pets?.active || p.pets.mode!=='passive'||(t.identityId&&!p.pets.vsPlayers))return;
  p[counter?'petCounter':'petAssist']={t,life:t.spawnSeq||t.deathSeq||0,until:at+4500};
}
function walk(p,d,at){
  const st=p.pets,e=st?.pets[st.active];
  if(!e||e.bond>=100||(p.hall&&p.room!=='veil')||d<=0||d>3.5)return false;
  const elapsed=Math.min(500,at-(p.petWalkAt||at));
  p.petWalkAt=at;
  e.walk=(e.walk||0)+Math.min(d,elapsed*.012);
  if(e.walk<100)return false;
  e.walk-=100;
  e.bond=Math.min(100,(e.bond||0)+1);
  e.careAt=at;
  st.revision++;
  return true;
}
function create({players,npcs,pickups,roomNpcs=()=>npcs,visible,collect,legal,strike,power,notify,emit,roll=()=>randomInt(1000)/10}){
  const id=t=>t.identityId||t.id;
  const life=t=>t.spawnSeq||t.deathSeq||0;
  function eligible(p,t,at,r){
    return legal(p,t,at) && (!t.identityId || (p.pets.vsPlayers && players.get(t.identityId)===t)) &&
      !(at<t.sleepUntil) && R.range(t,p)<=r && (p.encoreHome||(!R.inSafeZone(t.x,t.z)&&!R.sightBlocked(p.x,p.z,t.x,t.z)));
  }
  function select(p,at){
    const valid=(m,r)=>m&&at<m.until&&life(m.t)===m.life&&eligible(p,m.t,at,r);
    if(p.pets.mode==='passive'){
      for(const m of [p.petAssist,p.petCounter])if(valid(m,20))return m.t;
      return;
    }
    if(valid(p.petFocus,20))return p.petFocus.t;
    const list=p.pets.vsPlayers?roomNpcs(p).concat([...players.values()]):roomNpcs(p);
    let best=null,dist=Infinity;
    for(const t of list){
      if(!eligible(p,t,at,12))continue;
      const d=R.range(p,t);
      if(d<dist){best=t;dist=d;}
    }
    p.petFocus=best?{t:best,life:life(best),until:Infinity}:null;
    return best;
  }
  function impact(p,flight,at,stats){
    const {t,cardId}=flight;
    if(life(t)!==flight.life||!eligible(p,t,at,20))return;
    const {suit}=stats,proc=roll()<stats.chance;
    const raw=power(p)*stats.power;
    function hit(target,factor,effect,source){
      const before=target.hp;
      strike(p,target,target.hostile?target:null,{weaponId:'pet',pet:true,dmg:raw*factor,petCrit:effect==='crit'},at);
      if(target.hp>=before)return false;
      emit(p,{type:'petHit',cardId,from:p.identityId,targetId:id(target),x:target.x,z:target.z,effect,source});
      return true;
    }
    const crit=suit==='S'&&proc;
    if(!hit(t,crit?2:1,crit?'crit':proc?suit:''))return;
    if(proc&&suit==='H')p.hp=Math.min(p.maxHp,p.hp+stats.heal);
    if(proc&&suit==='D'){
      p.petShield=Math.min(16,(at<p.petShieldUntil?p.petShield:0)+stats.shield);
      p.petShieldUntil=at+5000;
    }
    if(proc&&suit==='C'){
      const others=(p.pets.vsPlayers?roomNpcs(p).concat([...players.values()]):roomNpcs(p))
        .filter(o=>o!==t && R.range(t,o)<=5 && eligible(p,o,at,20) && (p.encoreHome||!R.sightBlocked(t.x,t.z,o.x,o.z)))
        .sort((a,b)=>R.range(t,a)-R.range(t,b));
      for(const o of others.slice(0,stats.chain))hit(o,.6,'bounce',{x:t.x,z:t.z});
    }
    // 击杀可能重新生成了宠物状态，必须在结算后读取。
    const st=p.pets,first=!st.assisted;
    if(first){st.assisted=true;st.shards+=9;st.revision++;}
    if(first||proc&&(suit==='H'||suit==='D'))notify(p,first);
  }
  function fetchLoot(p,at,stats){
    const available=it=>it && !it.id.startsWith('death-') && ['coin','potion'].includes(it.type) &&
      visible(it,at,p) && R.range(p,it)<=stats.reach && !R.sightBlocked(p.x,p.z,it.x,it.z);
    if(p.petFetch){
      if(at<p.petFetch.end)return;
      const it=pickups.get(p.petFetch.id);
      p.petFetch=null;
      if(available(it))collect(p,it);
      p.petFetchAt=at+350;
    }
    if(at<p.petFetchAt)return;
    p.petFetchAt=at+300;
    let best=null;
    for(const it of pickups.values())if(available(it)&&(!best||R.range(p,it)<R.range(p,best)))best=it;
    if(!best)return;
    const ms=Math.round(220+R.range(p,best)*80);
    p.petFetch={id:best.id,end:at+ms};
    emit(p,{type:'petFetch',from:p.identityId,cardId:p.pets.active,x:best.x,z:best.z,ms});
  }
  function tick(p,at){
    const st=p.pets,cardId=st?.active,e=st?.pets[cardId];
    if(!e?.n||(p.hall&&!p.encoreHome)||p.state!=='alive'||p.hp<=0){reset(p);return;}
    const stats=R.companion(cardId,e.xp);
    if(!p.encoreHome)fetchLoot(p,at,stats);
    if(st.mode==='follow'||(!p.encoreHome&&R.inSafeZone(p.x,p.z))||at<p.hiddenUntil||at<p.sleepUntil||Math.abs(p.y||0)>3){
      p.petFocus=p.petAttack=null;
      return;
    }
    if(p.petAttack){
      if(at<p.petAttack.end)return;
      const f=p.petAttack;
      p.petAttack=null;
      if(f.cardId===cardId)impact(p,f,at,stats);
    }
    if(at<p.petNextAt)return;
    const t=select(p,at);
    if(!t){p.petNextAt=at+150;return;}
    const ms=Math.min(520,Math.round(240+R.range(p,t)*18));
    p.petAttack={t,cardId,life:life(t),end:at+ms};
    p.petNextAt=at+Math.round(stats.interval/(p.fate?.petRate||1));
    emit(p,{type:'petLaunch',from:p.identityId,cardId,targetId:id(t),x:t.x,z:t.z,ms});
  }
  return tick;
}
module.exports={modes,care,rollCandy,candyLimit,absorb,bond,walk,reset,note,create};
