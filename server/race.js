'use strict';
const {randomUUID,randomInt}=require('node:crypto');
const R=116, LAP=Math.PI*2*R, STEP=LAP/12, FEE=1000, LIMIT=300000, GRACE=20000;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const cars=['audi','bmw','wagon','ambulance'];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const near=p=>Math.hypot(p.x,p.z-108)<=7;
// Three overlapping discs approximate each car. The deepest contact determines separation.
function contact(a,b){
  if(Math.hypot(a.x-b.x,a.z-b.z)>6.4)return null;
  let v=null;
  for(const i of [-1.55,0,1.55])for(const j of [-1.55,0,1.55]){
    let x=a.x-b.x+i*Math.sin(a.rot)-j*Math.sin(b.rot);
    let z=a.z-b.z+i*Math.cos(a.rot)-j*Math.cos(b.rot);
    let d=Math.hypot(x,z);
    if(d>=2.65||v&&d>=v.d)continue;
    if(d<1e-6){x=a.x-b.x;z=a.z-b.z;if(!x&&!z)x=1;}
    const len=Math.hypot(x,z);
    v={x:x/len,z:z/len,d,push:2.66-d};
  }
  return v;
}
// World cars retain the game's regular driving input. Sweep to prevent tunnelling.
function traffic(veh,goal,others,players,send,at){
  const n=Math.max(1,Math.ceil(Math.hypot(goal.x-veh.x,goal.z-veh.z)/.7));
  for(let i=1;i<=n;i++){
    const a={x:veh.x+(goal.x-veh.x)*i/n,z:veh.z+(goal.z-veh.z)*i/n,rot:goal.rot};
    for(const b of others){
      if(b===veh)continue;
      const c=contact(a,b);
      if(!c)continue;
      const approaching=(goal.x-veh.x)*c.x+(goal.z-veh.z)*c.z<0;
      if(!approaching&&contact(veh,b))continue;
      const driver=players.get(b.driver);
      const impact=at>=(veh.bumpAt||0);
      const shift=driver && impact ? .45 : 0;
      if(shift){
        b.x=driver.x-=c.x*shift;
        b.z=driver.z-=c.z*shift;
        const rear=c.x*Math.sin(b.rot)+c.z*Math.cos(b.rot)<-.62;
        send(driver.ws,{type:'carBump',x:b.x,z:b.z,mul:rear ? .96 : .5,boost:rear?2:0});
        b.bumpAt=at+380;
      }
      goal.x=a.x+c.x*(c.push+.06);
      goal.z=a.z+c.z*(c.push+.06);
      if(impact)veh.bumpAt=at+380;
      send(goal.ws,{type:'carBump',x:goal.x,z:goal.z,mul:.25,boost:0,quiet:!impact});
      return true;
    }
  }
  return false;
}
function locate(d){
  const angle=d.s/R;
  d.x=Math.sin(angle)*d.r;d.z=Math.cos(angle)*d.r;
  d.rot=Math.PI/2+angle+d.turn;
}
function drive(d,dt,at){
  if(d.off||at<=d.freeze){d.speed=0;return;}
  const u=at-d.inputAt<650?d.input:null;
  const stop=!u||u.brake;
  d.speed+=((stop?0:u.gas*19)-d.speed)*(1-Math.exp(-dt*(stop?12:3)));
  const steer=stop?0:u.steer;
  const old=d.s;
  d.s=Math.max(-12,d.s+dt*d.speed*Math.cos(d.turn)*R/d.r);
  d.r-=dt*d.speed*Math.sin(d.turn);
  // Gentle self-centering. The inside line is faster, but scraping a rail costs speed.
  d.turn=wrap(d.turn-steer*dt*1.8*clamp(d.speed/5,-1,1)-(d.s-old)/R);
  if(Math.abs(steer)<.06&&Math.abs(d.turn)<1.2)d.turn*=Math.exp(-dt*1.55);
  if(d.r<113.35||d.r>118.65){
    d.r=clamp(d.r,113.35,118.65);
    d.speed*=Math.exp(-dt*.72);
    d.turn*=.55;
  }
  locate(d);
}
function bump(a,b,at){
  if(a.off||b.off||at<a.ghost||at<b.ghost)return;
  const c=contact(a,b);if(!c)return;
  const fx=Math.cos(a.s/R),fz=-Math.sin(a.s/R);
  const along=c.x*fx+c.z*fz,side=-c.x*fz+c.z*fx;
  for(const d of [a,b]){
    const dir=d===a?1:-1;
    d.s+=dir*c.push*along*.5;
    d.r=clamp(d.r+dir*c.push*side*.5,113.35,118.65);
    locate(d);
  }
  if(at<a.bumpAt+450||at<b.bumpAt+450)return;
  a.bumpAt=b.bumpAt=at;
  if(Math.cos(a.rot-b.rot)<-.5){a.speed*=.15;b.speed*=.15;}
  else if(Math.abs(along)>.65){
    const [lead,tail]=along>0?[a,b]:[b,a];
    lead.speed=Math.min(22,lead.speed+2);tail.speed*=.48;
  }else{a.speed*=.83;b.speed*=.83;}
}
function create({db,send,save,combat,clock=Date.now,eligible,prepare}){
  const active=new Map(),races=new Set(),watching=new Set();
  let lobby=[];
  db.exec(`CREATE TABLE IF NOT EXISTS race_stakes(
    race TEXT NOT NULL, player TEXT PRIMARY KEY, amount INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS race_records(
      player TEXT PRIMARY KEY, lap INTEGER, total INTEGER, wins INTEGER NOT NULL DEFAULT 0);`);
  const credit=db.prepare('UPDATE characters SET gold=gold+? WHERE identity_id=?');
  const stake=db.prepare('INSERT INTO race_stakes VALUES(?,?,?)');
  const clear=db.prepare('DELETE FROM race_stakes WHERE race=?');
  const award=db.prepare(`INSERT INTO race_records(player,lap,total,wins) VALUES(?,?,?,?)
    ON CONFLICT(player) DO UPDATE SET
    lap=coalesce(min(lap,excluded.lap),lap,excluded.lap),
    total=coalesce(min(total,excluded.total),total,excluded.total),wins=wins+excluded.wins`);
  // A committed, unsettled debit belongs to an interrupted match. Refund once at boot.
  db.transaction(()=>{
    for(const row of db.prepare('SELECT * FROM race_stakes').all()){
      if(!credit.run(row.amount,row.player).changes)throw Error('Race refund: missing character');
    }
    db.exec('DELETE FROM race_stakes');
  })();
  const boards=['lap','total','wins'].map(key=>db.prepare(
    'SELECT c.name,r.'+key+' AS value FROM race_records r JOIN characters c ON c.identity_id=r.player WHERE r.'+
    key+' > 0 ORDER BY value '+(key==='wins'?'DESC':'ASC')+',c.name,r.player LIMIT 20'));
  function board(p){
    send(p.ws,{type:'raceBoard',lists:boards.map(q=>q.all())});
  }
  const post=(p,text)=>send(p.ws,{type:'raceError',text});
  function info(p){
    send(p.ws,{type:'raceLobby',near:near(p)&&!p.hall,gold:p.gold,
      slots:lobby.map(v=>({name:v.p.name,kind:v.kind,ready:v.ready,mine:v.p===p}))});
  }
  function refresh(){for(const p of watching)info(p);}
  function leave(p){
    watching.delete(p);
    if(!lobby.some(v=>v.p===p))return;
    lobby=lobby.filter(v=>v.p!==p);
    for(const v of lobby)v.ready=false;
    refresh();
  }
  const available=p=>p&&p.hp>0&&p.state==='alive'&&!p.hall&&!p.racing&&near(p)&&eligible(p);
  function attach(p,d){
    prepare(p);
    p.racing=true;d.p=p;d.off=0;d.input=null;
  }
  function frame(r,at){
    const riders=r.drivers.map(d=>({name:d.name,kind:d.kind,x:d.x,z:d.z,rot:d.rot,s:d.s,
      speed:d.speed,passed:d.passed,off:d.off,freeze:d.freeze,bump:d.bumpAt,lap:d.best||0,ghost:d.ghost}));
    // Compare the last checkpoint cleared by both drivers for two seconds.
    const [a,b]=r.drivers;
    const gate=b?Math.min(a.passed,b.passed)-1:-1;
    const gap=gate>=0&&at-Math.max(a.splits[gate],b.splits[gate])<2000
      ?a.splits[gate]-b.splits[gate]:null;
    for(const [me,d] of r.drivers.entries())if(d.p){
      send(d.p.ws,{type:'raceFrame',race:r.id,start:r.start,at,me,riders,gap:gap===null?null:me?-gap:gap});
    }
  }
  function start(entries,at){
    const duel=entries.length===2;
    if(duel&&randomInt(2))entries.reverse();
    const id=randomUUID(),start=at+3000;
    const drivers=entries.map(({p,kind},i)=>{
      const d={id:p.identityId,name:p.name,kind,p,s:0,r:duel?(i?117.85:114.15):116,turn:0,
        passed:0,splits:[],best:null,total:null,lapAt:start,speed:0,freeze:0,ghost:0,bumpAt:0};
      locate(d);return d;
    });
    if(duel){
      db.transaction(()=>{
        for(const {p} of entries){
          if(p.gold<FEE)throw Error('余额不足');
          save({...p,gold:p.gold-FEE});
          stake.run(id,p.identityId,FEE);
        }
      })();
      lobby=[];
    }
    const r={id,drivers,start,last:start,next:at+80};
    races.add(r);
    for(const d of drivers){
      watching.delete(d.p);
      if(duel)d.p.gold-=FEE;
      attach(d.p,d);active.set(d.id,{r,d});
      combat(d.p);
    }
    frame(r,at);refresh();
  }
  function finish(r,winner,reason){
    if(!races.has(r))return;
    const duel=r.drivers.length===2;
    const payout=d=>!duel?0:!winner?FEE:winner===d?FEE*2:0;
    db.transaction(()=>{
      if(duel&&clear.run(r.id).changes!==2)throw Error('Race stakes unavailable');
      for(const d of r.drivers){
        const amount=payout(d);
        if(amount&&!credit.run(amount,d.id).changes)throw Error('Missing race character');
        award.run(d.id,d.best,d.total,duel&&winner===d?1:0);
      }
    })();
    races.delete(r);
    for(const d of r.drivers){
      active.delete(d.id);
      const p=d.p;
      if(!p)continue;
      p.racing=false;p.gold+=payout(d);
      send(p.ws,{type:'raceEnd',race:r.id,reason,duel,win:winner===d,draw:!winner,
        net:payout(d)-(duel?FEE:0),best:d.best,total:d.total,passed:d.passed,x:p.x,z:p.z});
      combat(p);
    }
  }
  function detach(p){
    leave(p);
    const slot=active.get(p.identityId);
    if(slot?.d.p===p){
      const d=slot.d;d.off=clock()+GRACE;d.p=null;d.input=null;d.speed=0;
    }
  }
  function resume(p){
    const slot=active.get(p.identityId);if(!slot)return;
    const {d,r}=slot;
    if(d.off&&clock()>=d.off){expire(r,clock());return;}
    attach(p,d);frame(r,clock());
  }
  function expire(r,at){
    if(r.drivers.some(d=>d.off&&d.off<=at)){
      const winner=r.drivers.find(d=>!d.off);
      finish(r,winner,'断线超时');return true;
    }
    return false;
  }
  function handle(p,m){
    if(!p)return;
    const at=clock(),slot=active.get(p.identityId);
    if(slot){
      const {d,r}=slot;
      if(d.p!==p||r.id!==m.race)return;
      if(m.action==='quit')return finish(r,r.drivers.find(v=>v!==d),'中途退出');
      if(m.action==='reset'&&at>=r.start&&at>=d.freeze){
        d.s=d.passed*STEP;d.r=r.drivers.length===1?116:r.drivers[0]===d?114.15:117.85;
        d.turn=0;d.freeze=at+3000;d.ghost=d.freeze+1000;d.speed=0;d.input=null;
        locate(d);frame(r,at);
      }
      if(m.action==='drive'&&Number.isFinite(m.gas)&&Number.isFinite(m.steer)){
        d.input={gas:clamp(m.gas,-.5,1),steer:clamp(m.steer,-1,1),brake:!!m.brake};
        d.inputAt=at;
      }
      return;
    }
    if(m.action==='board')return board(p);
    if(m.action==='leave')return leave(p);
    if(m.action==='view'){watching.add(p);info(p);return;}
    const mine=lobby.find(v=>v.p===p);
    if(!available(p)){leave(p);return post(p,'请步行到南侧起点，脱离战斗后再参加。');}
    if(['practice','create','join'].includes(m.action)){
      if(mine||!cars.includes(m.kind))return post(p,'请先退出原来的比赛。');
      if(m.action==='practice')return start([{p,kind:m.kind}],at);
      if(p.gold<FEE)return post(p,'双人赛需要 1,000 金币，可先免费练习。');
      if(lobby.length!==(m.action==='create'?0:1)){info(p);return post(p,'席位已变化，请重新选择。');}
      watching.add(p);lobby.push({p,kind:m.kind,ready:false,until:at+120000});
      return refresh();
    }
    if(m.action==='ready'&&mine&&lobby.length===2){
      if(!lobby.every(v=>available(v.p)&&v.p.gold>=FEE)){
        for(const v of lobby)v.ready=false;
        refresh();return post(p,'双方都需在起点并持有至少 1,000 金币。');
      }
      mine.ready=m.ready===true;
      if(lobby.every(v=>v.ready))return start([...lobby],at);
      refresh();
    }
  }
  function advance(r,at){
    if(expire(r,at))return;
    const end=r.start+LIMIT;
    while(r.last<Math.min(at,end)){
      const t=Math.min(r.last+20,at,end);
      const prev=r.drivers.map(d=>d.s);
      for(const d of r.drivers)drive(d,(t-r.last)/1000,t);
      if(r.drivers.length===2)bump(...r.drivers,t);
      // Each gate is the entire road width. Only a forward crossing counts.
      for(const [i,d] of r.drivers.entries()){
        const line=(d.passed+1)*STEP;
        if(prev[i]>=line||d.s<line||d.off||t<d.freeze)continue;
        const crossed=Math.round(r.last+(t-r.last)*(line-prev[i])/(d.s-prev[i]));
        d.passed++;
        d.splits.push(crossed);
        if(d.passed%12===0){
          d.best=Math.min(d.best??Infinity,crossed-d.lapAt);
          d.lapAt=crossed;
          if(d.passed===36)d.total=crossed-r.start;
        }
      }
      r.last=t;
      const done=r.drivers.filter(d=>d.total).sort((a,b)=>a.total-b.total);
      if(done.length)return finish(r,done[1]?.total===done[0].total?null:done[0],'冲线');
    }
    if(at>=end){
      const [a,b]=r.drivers;
      const diff=b?(a.passed-b.passed||a.s-b.s):0;
      return finish(r,Math.abs(diff)<.001?null:diff>0?a:b,'五分钟到时');
    }
    if(at>=r.next){frame(r,at);r.next=at+80;}
  }
  function tick(){
    const at=clock();
    for(const v of [...lobby])if(!available(v.p)||v.until<=at){
      leave(v.p);info(v.p);post(v.p,'已离开等候区或等候超时，未扣费。');
    }
    for(const r of races)advance(r,at);
  }
  return {tick,handle,detach,resume};
}
module.exports={create,traffic,contact};
