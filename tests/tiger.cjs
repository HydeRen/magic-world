// 对临时测试服运行：MAGIC_WS_URL=ws://127.0.0.1:8159/ws node tests/tiger.cjs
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
const npcFrom=(msg,id)=>msg.items.find(n=>n.id===id);
(async()=>{
  const victim=await join('来宾');
  let list=await victim.waitFor(m=>m.type==='npcList'&&m.items.some(n=>n.hostile&&!n.gate&&!n.rank),'普通反派');
  let enemy=list.items.filter(n=>n.hostile&&!n.gate&&!n.rank)
    .sort((a,b)=>Math.hypot(a.x+60,a.z)-Math.hypot(b.x+60,b.z))[0];
  while(!enemy){
    list=await victim.waitFor(m=>m.type==='npcList','npc list');
    enemy=list.items.filter(n=>n.hostile&&!n.gate&&!n.rank)
      .sort((a,b)=>Math.hypot(a.x+60,a.z)-Math.hypot(b.x+60,b.z))[0];
  }
  const enemyId=enemy.id;
  // 先远程挑衅，让反派拿到 40 秒仇恨，再把它拖到庆典附近找胖虎。
  const dirToTiger={x:-60-enemy.x,z:-enemy.z};
  const len=Math.hypot(dirToTiger.x,dirToTiger.z)||1;
  const stage={x:enemy.x+dirToTiger.x/len*10,z:enemy.z+dirToTiger.z/len*10};
  victim.send('move',{x:stage.x,z:stage.z});
  await delay(300);
  const aim={x:enemy.x-stage.x,z:enemy.z-stage.z};
  const alen=Math.hypot(aim.x,aim.z)||1;
  const castId=randomUUID();
  victim.send('cast',{castId,weaponId:'cards',x:stage.x,y:2,z:stage.z,dx:aim.x/alen,dy:0,dz:aim.z/alen});
  await delay(900);
  victim.send('hitClaim',{castId,weaponId:'cards',targetId:enemyId});
  await victim.waitFor(m=>m.type==='strike'&&m.targetId===enemyId,'lure strike',8000);
  let tigerSeen=false;
  for(let i=0;i<120&&!tigerSeen;i++){
    const currentMsg=await victim.waitFor(m=>m.type==='npcList'&&m.items.some(n=>n.id===enemyId),'enemy list',8000);
    const current=npcFrom(currentMsg,enemyId);
    assert(current&&current.hp>0,'enemy disappeared before tiger engagement');
    const tiger=currentMsg.items.find(n=>n.host);
    assert(tiger,'fat tiger missing from npc list');
    if(tiger.targetId===enemyId)tigerSeen=true;
    // 沿着“敌人 → 胖虎”的方向把玩家拉过去。
    const dx=-60-current.x,dz=-current.z,d=Math.hypot(dx,dz)||1;
    const step=Math.min(4,d-1);
    victim.send('move',{x:current.x+dx/d*Math.max(step,0),z:current.z+dz/d*Math.max(step,0)});
    await delay(120);
  }
  assert(tigerSeen,'fat tiger never targeted the chasing npc');
  const engaged=await victim.waitFor(m=>m.type==='notice'&&m.text.includes('胖虎挡在你面前'),'tiger engagement notice');
  assert(engaged.text.includes(enemy.name));
  const killed=await victim.waitFor(m=>
    (m.type==='notice'&&m.text.includes('胖虎帮你击败了 '+enemy.name)) ||
    (m.type==='pickupAdded'&&m.item.type==='coin'),'tiger kill/loot',25000);
  assert(killed);
  const combats=victim.messages.filter(m=>m.type==='combat');
  const lastCombat=combats.at(-1);
  if(lastCombat)assert.equal(lastCombat.character.state,'alive');
  console.log('TIGER_RESCUE_OK',enemy.name);
})().finally(()=>sockets.forEach(ws=>ws.close()));
