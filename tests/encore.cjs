'use strict';
const assert=require('node:assert/strict'),DB=require('better-sqlite3');
const {run,join,start,stop,db}=require('./local-world.cjs');
const wait=require('node:timers/promises').setTimeout;
run(async()=>{
  await start();
  for(const [job,name] of [['stage','alice'],['mentalist','bob'],['card','carl']])await join(job,name);
  await stop();
  const data=new DB(db);
  data.prepare('UPDATE characters SET x=125,z=-123,level=10,xp=910,hp=150,gold=450000,gear_json=?').run(JSON.stringify({glory:{stamps:120}}));
  await start();
  let a=await join('stage','alice'),b=await join('mentalist','bob'),c=await join('card','carl');
  function observe(p){
    p.ws.on('message',raw=>{
      const e=JSON.parse(raw);
      if(e.type==='snapshot'||e.type==='npcList')p.events.push(e);
    });
  }
  [a,b,c].forEach(observe);
  const act=(who,action,id,extra)=>who.send({type:'encore',action,id,...extra});
  const cosmetic=async(action,extra)=>{a.send({type:'glory',action,...extra});return a.take('glory')};
  assert(!(await cosmetic('forge',{level:0})).ok);
  act(a,'list');
  assert.equal((await a.take('encoreList')).stamps,120);
  a.move(-14,69);await wait(160);
  act(a,'solo');await a.take('encoreNotice');
  for(let level=0;level<5;level++){
    const res=await cosmetic('forge',{level});assert(res.ok,res.message);
    assert(!(await cosmetic('forge',{level})).ok);
  }
  assert((await cosmetic('wear',{id:'hand'})).ok);
  const sale=await cosmetic('buy',{id:'sigil'});
  assert(sale.ok);assert.equal(sale.gold,330000);assert.equal(sale.stamps,88);
  assert(!(await cosmetic('buy',{id:'sigil'})).ok);
  assert((await cosmetic('buy',{id:'deck'})).ok);
  a.move(125,-123);await wait(300);
  await b.take('snapshot',s=>s.players.some(p=>p.id===a.id&&p.glory.plus===5&&p.glory.title==='hand'&&p.glory.ring==='sigil'&&p.glory.trail==='deck'));
  console.log('PASS proximity, ownership, forge, repeat purchase, multiplayer cosmetics');
  act(a,'team');
  await a.take('encoreNotice',v=>v.text.includes('至少'));
  a.send({type:'squad',op:'invite',to:b.id});
  const {invite}=await b.take('squadState',v=>v.invite);
  b.send({type:'squad',op:'accept',key:invite.key});
  await a.take('squadState',v=>v.members.length===2);
  act(b,'team');
  await b.take('encoreNotice',v=>v.text.includes('队长'));
  b.move(109,-123);await wait(200);
  act(a,'team');
  await a.take('encoreNotice',v=>v.text.includes(b.character.name)&&v.text.includes('祭坛'));
  b.move(125,-123);await wait(200);
  act(a,'team');act(c,'solo');
  const {id}=await a.take('encoreState',v=>v.phase==='fight'&&v.team.length===2);
  const other=(await c.take('encoreState',v=>v.phase==='fight')).id;
  assert.notEqual(other,id);
  const entered=await a.take('session',s=>s.character.room===id);
  assert.equal(entered.character.glory.plus,5);
  await b.take('session',s=>s.character.room===id);
  const saved=data.prepare('SELECT room,x,z,gold,gear_json FROM characters WHERE identity_id=?');
  assert.equal(saved.get(a.id).room,'world');
  const move=(p,x,z)=>p.send({type:'move',hall:true,encore:id,x,y:0,z,rot:0});
  b.skill('summon');
  await b.take('spirits',s=>s.spirits.some(p=>p.ownerId===b.id));
  await c.take('npcList',s=>s.items.length&&s.items.every(n=>n.id.startsWith(other)));
  await a.take('snapshot',s=>s.players.length===1&&s.players[0].id===b.id);
  act(c,'leave',other);await c.take('encoreEnd');assert.equal(saved.get(c.id).gold,450000);
  console.log('PASS room isolation, island save, exit and summon');
  c.events.length=0;act(c,'solo');
  await c.take('encoreState',v=>v.phase==='fight'&&v.id!==other);
  const old=b;old.ws.terminate();await wait(360);b=await join('mentalist','bob');observe(b);
  await b.take('encoreState',v=>v.id===id&&v.phase==='fight');
  b.skill('summon');
  let done=false,left=false,stage=0;
  for(let i=0;i<560&&!done;i++){
    for(const p of [a,b]){
      for(const e of p.events.splice(0)){
        if(e.type==='npcList')p.mobs=e.items;
        if(e.type==='encoreState'){
          if(p===a&&e.wave!==stage){stage=e.wave;console.log('Act',stage)}
          if(e.phase==='choice'&&!e.ready){
            if(p===b&&!left){act(b,'leave',id);left=true}
            else if(p===a)act(a,'continue',id,{wave:e.wave});
          }
        }
        if(e.type==='encoreEnd'){
          if(p===a){assert(e.win,e.reason);assert.equal(e.reward,8);done=true}
          else assert.equal(e.reward,2);
          p.out=true;
        }
      }
      if(p.out)continue;
      const t=p.mobs?.find(n=>n.hp>0);
      if(!t)continue;
      const x=t.x*.65,z=t.z*.65;
      move(p,x,z);const angle=Math.atan2(t.x-x,t.z-z);
      p.send({type:'cast',targetId:t.id,angle});
      if(p===a){p.skill(i%2?'snowfall':'dove',t.id,angle)}
    }
    await wait(180);
  }
  assert(done&&left);
  assert.equal(JSON.parse(saved.get(a.id).gear_json).glory.stamps,96);
  assert.equal(JSON.parse(saved.get(b.id).gear_json).glory.stamps,122);
  assert.equal(saved.get(a.id).x,125);
  act(a,'leave',id);await wait(200);
  assert.equal(data.prepare('SELECT count(*) n FROM encore_results').get().n,2);
  console.log('PASS reconnect, two-person battle, bank at 2, continue solo, win, no double reward');
  const wipe=await c.take('encoreEnd',()=>true,45000);
  assert.match(wipe.reason,/全队倒下/);
  assert.equal(wipe.reward,0);
  const home=await c.take('session',s=>s.character.room==='world'&&s.character.hp>0);
  assert.equal(home.character.gold,450000);
  assert.equal(saved.get(c.id).room,'world');
  assert.equal(JSON.parse(saved.get(c.id).gear_json).glory.stamps,120);
  await stop();await start();
  a=await join('stage','alice');
  const persisted=await cosmetic('list');
  assert.equal(persisted.look.plus,5);
  assert.equal(persisted.look.ring,'sigil');
  assert.equal(persisted.gold,320000);
  assert.equal(persisted.stamps,96);
  assert.equal(persisted.wins,1);
  assert(persisted.owned.includes('clear'));
  act(a,'list');
  const board=await a.take('encoreList');
  assert.equal(board.board.length,1);
  assert.equal(board.board[0].wins,1);
  console.log('PASS wipe without loss, restart, saved cosmetics, title and leaderboard');
  data.close();
});
