'use strict';
// A machine is shared scenery. Runs belong to an authenticated socket, never to the map.
const {randomInt,randomUUID}=require('node:crypto');
function shuffle(list){
  for(let i=list.length-1;i>0;i--){
    const j=randomInt(i+1);
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
function sprint(){
  return shuffle(Array.from({length:52},(_,i)=>i)).map(card=>{
    const options=new Set([card]);
    while(options.size<3)options.add(randomInt(52));
    return {card,options:shuffle([...options])};
  });
}
function deal(mode,round,slot){
  const cups=mode==='CUPS';
  const first=randomInt(2)*2;
  const trick=!cups && round>0 && randomInt(100)<35;
  const cards=trick?[0,1,2]:shuffle([0,1,2]);
  // The same heart king is flashed twice on a false deal. The ace went out first.
  const order=[first,2-first,1];
  let answer=cups?slot:order[cards.indexOf(0)];
  const moves=[];
  let duration=cups?(round?280:800):1392;
  for(let i=0;i<4+Math.min(round>>1,4);i++){
    if(cups&&randomInt(100)<45){
      const a=randomInt(2);
      moves.push({a,b:a+1,feint:true,ms:271});
      duration+=271;
    }
    const [a,b]=shuffle([0,1,2]);
    const ms=cups?238+randomInt(50):174+randomInt(35);
    moves.push({a,b,ms});
    duration+=ms;
    if(answer===a)answer=b;
    else if(answer===b)answer=a;
  }
  const plan=cups?{slot,moves}:{first,faces:trick?[1,1]:cards.slice(0,2),moves};
  return {plan,duration,answer};
}
function create({db,send,now,drivenCar}){
  db.exec(`CREATE TABLE IF NOT EXISTS stack_bests(
    mode TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL,
    value INTEGER NOT NULL, achieved INTEGER NOT NULL, PRIMARY KEY(mode,player))`);
  const save=db.prepare(`INSERT INTO stack_bests VALUES (?,?,?,?,?)
    ON CONFLICT(mode,player) DO UPDATE SET value=excluded.value,name=excluded.name,achieved=excluded.achieved
    WHERE CASE WHEN excluded.mode='SPRINT' THEN excluded.value<value ELSE excluded.value>value END`);
  const boards=['SPRINT','CUPS','MONTE'].map(mode=>[mode,db.prepare(
    'SELECT name,value FROM stack_bests WHERE mode=? ORDER BY value '+(mode==='SPRINT'?'ASC':'DESC')+',achieved ASC LIMIT 10')]);
  function handle(session,m){
    const p=session.player,at=now();
    const reply=data=>send(session.ws,{type:'stack',request:m.request,...data});
    const fail=error=>reply({error});
    if(m.action==='leave'){delete session.stack;return}
    if(!Number.isSafeInteger(m.request))return;
    if(!p||p.state!=='alive'||p.hp<=0||p.hall||p.star||drivenCar(p)||(p.room||'world')!=='world'||Math.hypot(p.x+5.3,p.z-47.8)>4.5){
      delete session.stack;
      return fail('请步行到奥莱门口的游戏机旁');
    }
    if(m.action==='board'){
      if(at<session.stackBoardAt)return fail('请稍后刷新');
      session.stackBoardAt=at+500;
      return reply({boards:Object.fromEntries(boards.map(([mode,q])=>[mode,q.all(mode)]))});
    }
    if(m.action==='start'){
      if(!['CUPS','SPRINT','MONTE'].includes(m.mode)||at<session.stackStartAt)return fail('请稍后再试');
      session.stackStartAt=at+300;
      const run=session.stack={id:randomUUID(),mode:m.mode,start:at,round:0,score:0};
      if(m.mode==='SPRINT'){
        run.questions=sprint();
        return reply({id:run.id,questions:run.questions});
      }
      run.deal=deal(run.mode,0,randomInt(3));
      run.ready=at+run.deal.duration;
      return reply({id:run.id,plan:run.deal.plan});
    }
    const r=session.stack;
    if(!r||r.id!==m.id)return fail('本局已结束，请重新开始');
    const best=value=>save.run(r.mode,p.identityId,p.name,value,at).changes>0;
    if(m.action==='finish'&&r.mode==='SPRINT'){
      delete session.stack;
      const ms=at-r.start;
      const picks=m.picks;
      if(!Array.isArray(picks)||picks.length!==52||!picks.every(isSlot))return fail('本轮答题记录无效');
      const wrong=r.questions.filter((q,i)=>q.options[picks[i]]!==q.card).length;
      if(wrong>=3||ms<51*170+wrong*330-(wrong?330:0)||ms>90000)return fail('未达到计时上榜条件');
      return reply({ms,best:best(ms)});
    }
    if(m.action!=='pick'||r.mode==='SPRINT'||!isSlot(m.pick)||m.round!==r.round||at<r.ready)return fail('本轮尚未就绪');
    const answer=r.deal.answer;
    const improved=m.pick===answer && best(++r.score);
    r.deal=deal(r.mode,++r.round,answer);
    r.ready=at+850+r.deal.duration;
    reply({answer,score:r.score,best:improved,plan:r.deal.plan});
  }
  return {handle};
}
function isSlot(x){return Number.isInteger(x)&&x>=0&&x<=2}
module.exports={create,deal,sprint};
