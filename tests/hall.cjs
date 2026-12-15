// 对临时测试服运行：MAGIC_WS_URL=ws://127.0.0.1:8154/ws node tests/hall.cjs
const WebSocket=require('ws');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const url=process.env.MAGIC_WS_URL;
assert(url,'请指定临时测试服 MAGIC_WS_URL');
const sockets=[];
async function join(name){
  const ws=new WebSocket(url), messages=[];
  sockets.push(ws);
  ws.on('message',raw=>messages.push(JSON.parse(raw)));
  const send=(type,data={})=>ws.send(JSON.stringify({type,...data}));
  const take=async(type,filter=()=>true)=>{
    for(let i=0;i<150;i++){
      const k=messages.findIndex(m=>m.type===type && filter(m));
      if(k>=0)return messages.splice(k,1)[0];
      await delay(25);
    }
    throw Error(`${name}: ${type} timeout`);
  };
  await new Promise((ok,fail)=>{ws.once('open',ok);ws.once('error',fail)});
  send('hello',{token:randomUUID()});
  await take('session');
  send('createCharacter',{name,classId:'card'});
  const id=(await take('session')).identityId;
  const enter=async()=>{
    send('move',{x:0,z:-58});
    send('door',{enter:true});
    assert.equal((await take('session')).character.hall,true);
    send('move',{x:0,z:4,hall:true});
    await take('table');
  };
  return {send,take,id,enter,messages};
}
(async()=>{
  const a=await join('甲'), b=await join('乙');
  a.send('door',{enter:true});
  await a.take('error',m=>m.code==='door');
  await a.enter();
  a.send('chat',{text:'厅内讨论'});
  await a.take('chat');
  assert.equal(b.messages.some(m=>m.type==='chat'),false);
  await b.enter();
  a.send('table');
  const reveal=await b.take('table',m=>m.name==='甲');
  assert.equal((await a.take('table')).card,reveal.card);
  a.send('club',{action:'add',to:b.id});
  await b.take('people',m=>m.list.some(u=>u.id===a.id&&u.status==='incoming'));
  b.send('club',{action:'add',to:a.id});
  await a.take('people',m=>m.list.some(u=>u.id===b.id&&u.status==='friend'));
  await delay(850);
  a.send('club',{action:'dm',to:b.id,text:'私聊测试'});
  assert.equal((await b.take('dm')).text,'私聊测试');
  await delay(850);
  a.send('club',{action:'idea',text:'创意一'});
  const post=(await a.take('wall')).posts[0];
  b.send('club',{action:'like',post:post.id});
  assert.equal((await b.take('wall')).posts[0].likes,1);
  await delay(550);
  a.send('skill');
  a.send('sweep');
  a.send('cast',{castId:'inside',weaponId:'cards'});
  a.send('hitClaim',{castId:'inside',targetId:b.id});
  b.send('chat',{text:'我看到了'});
  await a.take('chat',m=>m.from===b.id);
  await delay(250);
  assert(!b.messages.some(m=>['cast','hit','sweep','skill'].includes(m.type)));
  a.messages.length=0;
  a.send('door',{enter:false});
  assert.equal((await a.take('session')).character.hall,false);
  let enemy=null;
  for(let i=0;i<40&&!enemy;i++){
    const npcs=(await a.take('npcList')).items;
    assert.equal(npcs.filter(n=>n.fan&&!n.hostile).length,5);
    enemy=npcs.find(n=>n.gate&&Math.hypot(n.x,n.z+58)>5);
  }
  assert(enemy,'no gate enemy outside the door safe ring');
  const direction=enemy.x<0?-1:1;
  a.send('move',{x:enemy.x+direction*1.5,z:enemy.z});
  const warning=(await a.take('npcList',m=>m.items.some(n=>n.id===enemy.id&&n.windup))).items.find(n=>n.id===enemy.id);
  a.messages.length=0;
  a.send('move',{x:warning.x-direction*1.5,z:warning.z});
  await a.take('npcList',m=>m.items.some(n=>n.id===enemy.id&&!n.windup));
  assert(!a.messages.some(m=>m.type==='hit'&&m.from===enemy.id));
  a.send('move',{x:warning.x+direction*1.5,z:warning.z});
  for(let i=0;i<3;i++){
    a.send('sweep'); await a.take('sweep');
    if(i<2) await delay(1300);
  }
  await a.take('npcLoot');
  const loot=a.messages.filter(m=>m.type==='pickupAdded' && m.item.type==='coin');
  assert(loot.length>=2);
  const {id,x,z}=loot[0].item;
  a.send('move',{x,z});a.send('pickup',{itemId:id});
  await a.take('combat',m=>m.character.gold===60);
  assert(!b.messages.some(m=>['sweep','pickupAdded','npcLoot'].includes(m.type)));
  console.log('HALL_CHAT_PEACE_LOOT_OK');
})().finally(()=>sockets.forEach(ws=>ws.close()));
