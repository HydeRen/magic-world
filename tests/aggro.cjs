// 对临时测试服运行：MAGIC_WS_URL=ws://127.0.0.1:8161/ws node tests/aggro.cjs
const assert=require('node:assert/strict');
const WS=require('ws');
const {once}=require('node:events');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
assert(process.env.MAGIC_WS_URL,'请指定独立测试服 MAGIC_WS_URL');
const sockets=[];
async function join(name){
  const ws=new WS(process.env.MAGIC_WS_URL),messages=[];
  sockets.push(ws);
  ws.on('message',raw=>messages.push(JSON.parse(raw)));
  await once(ws,'open');
  const send=(type,data={})=>ws.send(JSON.stringify({type,...data}));
  async function waitFor(predicate,label,timeout=25000){
    const started=Date.now();
    while(Date.now()-started<timeout){
      const index=messages.findIndex(predicate);
      if(index>=0)return messages.splice(index,1)[0];
      await delay(25);
    }
    throw Error('timeout: '+label);
  }
  send('hello',{token:randomUUID()});
  let state=await waitFor(m=>m.type==='session','session');
  if(state.status==='need_create'){
    send('createCharacter',{name,classId:'card'});
    state=await waitFor(m=>m.type==='session','created session');
  }
  return {ws,send,messages,waitFor,id:state.identityId};
}
(async()=>{
  const victim=await join('射手');
  const pickEnemy=list=>{
    const normal=list.items.filter(n=>n.hostile&&!n.rank&&!n.gate);
    const pool=normal.length?normal:list.items.filter(n=>n.hostile&&!n.rank);
    return pool.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  };
  let list=await victim.waitFor(m=>m.type==='npcList'&&m.items.some(n=>n.hostile&&!n.rank),'enemy list');
  let enemy=pickEnemy(list);
  while(!enemy){
    list=await victim.waitFor(m=>m.type==='npcList','npc list');
    enemy=pickEnemy(list);
  }
  const initial={x:enemy.x,z:enemy.z};
  assert(Math.hypot(initial.x,initial.z)<100);
  victim.send('move',{x:initial.x,z:initial.z+18});
  await delay(2400); // 等出生保护盾结束
  // 敌人会巡逻，30 秒还会重新刷新；打空或丢失仇恨就重新挑衅一次。
  let hit=null;
  const deadline=Date.now()+60000;
  while(!hit && Date.now()<deadline){
    list=await victim.waitFor(m=>m.type==='npcList','fresh enemy list');
    const current=list.items.find(n=>n.id===enemy.id);
    if(!current||current.hp<=0){ enemy=pickEnemy(list)||enemy; }
    else enemy=current;
    const castSpot={x:enemy.x,z:enemy.z+16};
    victim.send('move',{x:castSpot.x,z:castSpot.z});
    await delay(220);
    const castId=randomUUID();
    victim.send('cast',{castId,weaponId:'cards',x:castSpot.x,y:2,z:castSpot.z,dx:0,dy:0,dz:-1});
    await delay(700);
    victim.send('hitClaim',{castId,targetId:enemy.id,weaponId:'cards'});
    try{ await victim.waitFor(m=>m.type==='strike'&&m.targetId===enemy.id,'lure strike',3500); }
    catch{ await delay(400); continue; }
    try{ hit=await victim.waitFor(m=>m.type==='hit'&&m.from===enemy.id,'npc chased and hit shooter',12000); }
    catch{ await delay(400); }
  }
  assert(hit,'npc never chased and hit the shooter');
  assert.equal(hit.hp,92);
  console.log('RANGED_AGGRO_OK',enemy.name);
})().finally(()=>sockets.forEach(ws=>ws.close()));
