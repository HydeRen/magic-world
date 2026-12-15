const assert=require('node:assert/strict');
const WS=require('ws');
const {once}=require('node:events');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const sockets=[];
async function join(token=randomUUID()){
  assert(process.env.MAGIC_WS_URL,'请指定独立测试服');
  const ws=new WS(process.env.MAGIC_WS_URL),messages=[];
  sockets.push(ws);
  ws.on('message',m=>messages.push(JSON.parse(m)));
  await once(ws,'open');
  const send=(type,data={})=>ws.send(JSON.stringify({type,...data}));
  async function take(type,test=()=>true){
    for(let j=0;j<120;j++){
      const k=messages.findIndex(m=>m.type===type&&test(m));
      if(k!==-1)return messages.splice(k,1)[0];
      await delay(25);
    }
    throw Error('timeout: '+type);
  }
  send('hello',{token});
  let state=await take('session');
  if(state.status==='need_create'){
    send('createCharacter',{name:'来宾',classId:'card'});state=await take('session');
  }
  return {ws,token,send,take,state,id:state.identityId,messages};
}
(async()=>{
  const a=await join(),b=await join();
  b.send('chat',{text:'生日快乐'});
  await b.take('chat');
  a.send('move',{x:-57,z:0});
  for(let i=0;i<12;i++){
    a.send('chat',{text:'胖虎，生日快乐！'});
    try{await a.take('combat',m=>m.character.skewer);break;}
    catch(e){if(i===11)throw e;await delay(900);}
  }
  a.send('eat');await a.take('notice',m=>m.text.includes('已满'));
  a.ws.close();await once(a.ws,'close');
  const c=await join(a.token);
  assert(c.state.character.skewer);
  assert(!b.messages.some(m=>m.type==='combat'&&m.character.skewer));
  await delay(2100);
  b.send('move',{x:-57,z:1});b.send('sweep');
  await c.take('hit');
  c.send('eat');c.send('eat');
  const after=(await c.take('combat',m=>!m.character.skewer)).character;
  assert.equal(after.hp,after.maxHp);
  const {x,z}= (await c.take('snapshot')).car;
  for(const u of [b,c])u.send('move',{x,z});
  c.send('ride');await c.take('car',m=>m.car.driver===c.id);
  b.send('ride');await b.take('notice',m=>m.text.includes('驾驶员'));
  c.send('move',{driving:true,x:39,z:-60});
  await b.take('snapshot',m=>m.car.driver===c.id&&m.car.z===-60);
  c.ws.close();await b.take('car',m=>m.car.driver===null&&m.car.z===-60);
  console.log('PARTY_SNACK_CAR_OK');
})().finally(()=>sockets.forEach(s=>s.close()));
