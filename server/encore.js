'use strict';
const {randomUUID}=require('node:crypto');
const Glory=require('./glory');
const core=import('miaoda-game-wave-core');
const altar=p=>Math.hypot(p.x-125,p.z+125)<=6;
const prize=[1,1,1,2,3];
const sets=[
  ['捣蛋鸽','dove',50,8],['偷食材的小贼','',72,11],['精英·方块','',125,15],
  ['谢幕人','shadowBoss',315,19],['夜幕公爵','',540,24]
];
// Separate scheduler for each act so continuing parties can change size.
function groups(w,n){
  const pack=(type,count=1)=>({type:String(type),count,interval:1.1});
  return [[pack(0,n+2)],[pack(1,n+2)],[pack(2,n),pack(0,2)],
    [pack(3),pack(1,n)],[pack(4),pack(2,Math.max(1,n-1))]][w];
}
function create({db,players,send,save,eligible,enter,leave,sync,hit,refresh}){
  const rooms=new Map(),byPlayer=new Map();
  db.exec(`CREATE TABLE IF NOT EXISTS encore_results(
    run TEXT, player TEXT, reward INTEGER, ms INTEGER, won INTEGER, PRIMARY KEY(run,player))`);
  const insert=db.prepare('INSERT OR IGNORE INTO encore_results VALUES(?,?,?,?,?)');
  const ranking=db.prepare(`SELECT c.name,count(*) wins,min(e.ms) best FROM encore_results e
    JOIN characters c ON c.identity_id=e.player WHERE won=1 GROUP BY player ORDER BY wins DESC,best,c.name LIMIT 20`);
  const pay=db.transaction((r,p,reward,win)=>{
    const g=Glory.read(p.glory);
    if(reward&&insert.run(r.id,p.identityId,reward,Date.now()-r.start,win?1:0).changes){
      g.stamps+=reward;if(win)g.wins++;
    }
    save({...p,glory:g});return g;
  });
  const notify=(p,text)=>send(p.ws,{type:'encoreNotice',text});
  const can=p=>p&&p.state==='alive'&&p.hp>0&&!p.hall&&altar(p)&&eligible(p);
  function list(p){
    const available=[...rooms.values()].filter(r=>r.phase==='lobby'&&r.team.size<4)
      .map(r=>({id:r.id,name:[...r.team.values()][0].p.name,count:r.team.size}));
    send(p.ws,{type:'encoreList',available,board:ranking.all(),stamps:p.glory?.stamps||0});
  }
  function status(r){
    const team=[...r.team.values()].map(({p,away,ready})=>({name:p.name,away:!!away,ready:!!ready,hp:p.hp,max:p.maxHp}));
    for(const [id,m] of r.team)if(!m.away)send(m.p.ws,{type:'encoreState',id:r.id,phase:r.phase,wave:r.w+1,
      team,host:id===r.team.keys().next().value,ready:!!m.ready,carried:r.carried,seconds:Math.max(0,Math.ceil((r.until-Date.now())/1000))});
  }
  function finish(r,m,reward,reason,win=false){
    const p=m.p,id=p.identityId;
    if(!r.team.has(id))return;
    if(r.phase!=='lobby')p.glory=pay(r,p,reward,win);
    r.team.delete(id);byPlayer.delete(id);
    if(!r.team.size)rooms.delete(r.id);
    if(r.phase!=='lobby')leave(p,!m.away);
    if(!m.away)send(p.ws,{type:'encoreEnd',reason,reward,win});
  }
  function end(r,text,win=false){
    for(const m of [...r.team.values()])finish(r,m,win?r.carried:0,text,win);
  }
  function round(r){
    if(!r.team.size)return;
    r.w++;r.phase='fight';r.until=Date.now()+180000;
    const size=r.team.size;
    for(const m of r.team.values()){
      m.ready=false;
      if(r.w>0){m.p.hp=m.p.maxHp;refresh(m.p)}
    }
    r.units.length=0;
    let seq=0;
    r.runner=new r.WaveRunner({waves:[{groups:groups(r.w,size),completeOn:'cleared'}]});
    r.runner.onSpawn(({type})=>{
      const k=Number(type),[name,modelKind,hp,power]=sets[k],boss=k>=3;
      const a=(seq++%4)*Math.PI/2+.25+(r.w*.45)+Math.floor(seq/5)*.38;
      const x=Math.sin(a)*10,z=-Math.cos(a)*10;
      const maxHp=Math.round(hp*(1+(size-1)*(boss?.65:.14)));
      r.units.push({id:r.id+'-'+r.w+'-'+seq,name,modelKind,room:r.id,hostile:true,
        rank:boss?'boss':k===2?'elite':'normal',radius:boss?1.8:1.1,
        x,z,y:0,tx:x,tz:z,maxHp,hp:maxHp,angle:0,moving:false,level:[3,5,7,9,10][k],
        armor:k*3,windup:0,next:Date.now()+1200,dmgBy:{},power,spawnSeq:seq});
    });
    r.runner.onComplete(()=>{
      r.carried+=prize[r.w];
      if(r.w===4)return end(r,'五幕通关',true);
      r.phase=r.w%2?'choice':'rest';r.until=Date.now()+(r.phase==='choice'?20000:3000);
      status(r);
    });
    r.runner.start();status(r);
  }
  function begin(r){
    if(![...r.team.values()].every(m=>can(m.p)))return end(r,'队员已离开祭坛，请重新组队');
    r.start=Date.now();
    let i=0;
    for(const m of r.team.values())enter(m.p,r.id,i++);
    round(r);
  }
  function add(r,p){
    r.team.set(p.identityId,{p});byPlayer.set(p.identityId,r);status(r);
  }
  function handle(p,msg){
    const id=p.identityId,r=byPlayer.get(id),m=r?.team.get(id);
    if(r){
      if(msg.action==='state')return status(r);
      if(msg.id!==r.id)return;
      if(msg.action==='leave'){
        if(msg.wave!=null&&msg.wave!==r.w+1)return status(r);
        const take=r.phase==='choice';
        finish(r,m,take?r.carried:0,take?'已带走奖励':'已离开加演');status(r);return;
      }
      if(r.phase==='lobby'&&msg.action==='start'&&id===r.team.keys().next().value)return begin(r);
      if(r.phase==='choice'&&msg.wave===r.w+1&&msg.action==='continue'){m.ready=true;status(r)}
      return;
    }
    if(!can(p))return notify(p,'请在英灵祭坛中央水晶旁开始，战斗结束后稍等几秒');
    if(msg.action==='list')return list(p);
    if(msg.action==='join'){
      const target=rooms.get(msg.id);
      if(!target||target.phase!=='lobby'||target.team.size>=4){list(p);return notify(p,'该队已出发或满员')}
      return add(target,p);
    }
    if(msg.action!=='solo'&&msg.action!=='create')return;
    core.then(({WaveRunner})=>{
      if(players.get(id)!==p||byPlayer.has(id)||!can(p))return;
      const room={id:'encore-'+randomUUID(),team:new Map(),units:[],w:-1,phase:'lobby',until:Date.now()+120000,
        carried:0,WaveRunner};
      rooms.set(room.id,room);add(room,p);if(msg.action==='solo')begin(room);
    }).catch(err=>{console.error(err);notify(p,'暂时无法开场')});
  }
  function tick(at){
    for(const r of rooms.values()){
      for(const m of [...r.team.values()]){
        if(r.phase==='lobby'&&!can(m.p))finish(r,m,0,'已离开祭坛');
        else if(m.away&&at>=m.away)finish(r,m,r.phase==='choice'?r.carried:0,'离线');
      }
      if(!r.team.size)continue;
      if(r.phase==='lobby'){
        if(at>=r.until)end(r,'组队已超时');
        continue;
      }
      if(r.phase==='choice'){
        if(at>=r.until)for(const m of [...r.team.values()])if(!m.ready||m.away)finish(r,m,r.carried,'自动收工');
        if(r.team.size&&[...r.team.values()].every(m=>m.ready&&!m.away))round(r);
      }else if(r.phase==='rest'){if(at>=r.until)round(r)}
      else if(at>=r.until){end(r,'本幕时间已到');continue}
      else{
        const live=[...r.team.values()].filter(m=>!m.away&&m.p.hp>0).map(m=>m.p);
        if(!live.length){
          if(![...r.team.values()].some(m=>m.away&&m.p.hp>0))end(r,'全队倒下，未带走印章');
          continue;
        }
        r.runner.update(.25);
        for(const n of r.units){
          if(!n.hp||at<n.sleepUntil)continue;
          const dist=p=>Math.hypot(n.x-p.x,n.z-p.z);
          const t=live.filter(p=>p.hp>0).sort((a,b)=>dist(a)-dist(b))[0];
          if(!t)break;
          const d=dist(t),boss=n.rank==='boss',range=boss?3:2.1;
          n.moving=false;
          if(n.windup){
            if(at>=n.windup){
              for(const p of live)if(p.hp>0&&Math.hypot(n.tx-p.x,n.tz-p.z)<n.aoeRange)hit(n,p,n.power,at,'npc');
              n.windup=0;n.next=at+1300;
            }
          }else if(d>range){
            const f=Math.min(1,(at<n.slowUntil?.37:.86)/d);
            n.angle=Math.atan2(t.x-n.x,t.z-n.z);n.x+=(t.x-n.x)*f;n.z+=(t.z-n.z)*f;n.moving=true;
          }else if(at>=n.next){
            n.tx=t.x;n.tz=t.z;n.aoeRange=boss?3.6:1.8;n.windupKind='aoe';n.castMs=boss?1250:900;n.windup=at+n.castMs;
          }
        }
      }
      if(r.team.size){sync(r.id);if(!r.next||at>=r.next){r.next=at+1000;status(r)}}
    }
  }
  return {handle,tick,has:p=>byPlayer.has(p.identityId),units:id=>rooms.get(id)?.units||[],
    killed(n){
      const r=rooms.get(n.room);
      if(r&&r.phase==='fight'&&!n.reported&&r.units.includes(n)){
        n.reported=true;r.runner.reportKilled();
      }
    },
    detach(p){
      const r=byPlayer.get(p.identityId),m=r?.team.get(p.identityId);
      if(!m)return;
      if(r.phase==='lobby'){finish(r,m,0,'队伍已离开');status(r)}
      else{m.away=Date.now()+20000;status(r)}
    },
    resume(p){
      const r=byPlayer.get(p.identityId),m=r?.team.get(p.identityId);
      if(!m?.away)return;
      const old=m.p;
      m.p=p;m.away=0;
      enter(p,r.id,0,old);
      status(r);
    }};
}
module.exports={create};
