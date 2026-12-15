/*
 * 安全区与守卫测试：
 * 1) 站在培根魔术店门口不会无故吸引反派；
 * 2) 主动远程挑衅后，反派会追进安全区；
 * 3) 店门口的爱好者 NPC 会出手把它打退或击败。
 * 仅对临时测试服运行：
 *   MAGIC_WS_URL=ws://127.0.0.1:8161/ws node tests/sanctuary.cjs
 */
const WebSocket = require('ws');
const crypto = require('crypto');
const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Client {
  constructor(name){ this.name=name; this.messages=[]; this.session=null; }
  async connect(token){
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw=>{
      let m; try{ m=JSON.parse(raw); }catch{ return; }
      this.messages.push(m);
      if(m.type==='session') this.session=m;
    });
    await new Promise((res,rej)=>{ this.ws.once('open',res); this.ws.once('error',rej); });
    this.send({type:'hello',token});
    await this.waitFor(m=>m.type==='session','session');
    if(this.session.status==='need_create'){
      this.send({type:'createCharacter',name:this.name,classId:'card'});
      this.session=await this.waitFor(m=>m.type==='session'&&m.status==='alive','created');
    }
  }
  send(obj){ this.ws.send(JSON.stringify(obj)); }
  clear(){ this.messages.length=0; }
  waitFor(pred,label='message',timeout=8000){
    const find=()=>[...this.messages].reverse().find(m=>{try{return pred(m);}catch{return false;}});
    const hit=find(); if(hit) return Promise.resolve(hit);
    return new Promise((resolve,reject)=>{
      const t=setInterval(()=>{ const m=find(); if(m){clearInterval(t);resolve(m);} },25);
      setTimeout(()=>{ clearInterval(t); reject(new Error(this.name+' timeout: '+label)); },timeout);
    });
  }
  close(){ try{this.ws&&this.ws.close();}catch{} }
}
function ok(msg){ console.log('OK',msg); }

(async()=>{
  const a = new Client('安全区测试');
  try{
    await a.connect('sanctuary-'+crypto.randomUUID());
    await sleep(600);
    let list = await a.waitFor(m=>m.type==='npcList'&&m.items.some(n=>n.hostile&&!n.rank),'enemy list');
    const pick = [...list.items].filter(n=>n.hostile&&!n.rank).sort((x,y)=>y.z-x.z)[0];

    // 1) 站在店门口：不应有反派主动锁定
    a.send({type:'move',x:0,y:0,z:62,rot:0,moving:false});
    await sleep(4500);
    list = await a.waitFor(m=>m.type==='npcList','npc list while safe');
    if(list.items.some(n=>n.hostile&&n.targetId===a.session.identityId))
      throw new Error('ASSERT FAIL: villain targeted player inside shop sanctuary');
    ok('站在店门口不会被反派主动锁定');

    // 2) 远程挑衅，刷新 30 秒仇恨，再把玩家传送到店里
    const spot={x:pick.x,z:pick.z+12};
    a.send({type:'move',x:spot.x,y:0,z:spot.z,rot:0,moving:false});
    await sleep(200);
    a.clear();
    const castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:spot.x,y:2,z:spot.z,dx:0,dy:0,dz:-1});
    await sleep(620);
    a.send({type:'hitClaim',targetId:pick.id,weaponId:'cards',castId});
    await a.waitFor(m=>m.type==='strike'&&m.targetId===pick.id,'lure hit',4000)
      .catch(e=>{ console.log('MSGS', JSON.stringify(a.messages.filter(m=>!['snapshot','npcList','pickups'].includes(m.type)).slice(-8))); throw e; });
    ok('远程命中成功，反派进入追击');

    a.send({type:'move',x:0,y:0,z:62,rot:0,moving:false});
    let entered=false, damaged=false, killed=false, guardHits=0;
    const started=Date.now();
    while(Date.now()-started<45000){
      await sleep(400);
      guardHits = a.messages.filter(m=>m.type==='guardStrike'&&m.targetId===pick.id).length;
      const npcs=(await a.waitFor(m=>m.type==='npcList','npc list',3000)).items;
      const enemy=npcs.find(n=>n.id===pick.id);
      if(!enemy){ killed=true; break; }
      if(Math.hypot(enemy.x-0,enemy.z-62)<20) entered=true;
      if(enemy.hp<(pick.hp||60)) damaged=true;
      if(killed||damaged&&entered&&guardHits>0) break;
    }
    if(!entered&&!killed) throw new Error('ASSERT FAIL: lured villain never entered shop sanctuary');
    if(!damaged&&!killed) throw new Error('ASSERT FAIL: guards never damaged the lured villain');
    if(!killed&&!guardHits) throw new Error('ASSERT FAIL: no guardStrike events');
    ok(`反派被引进店门口并被守卫打${killed?'退':'伤'} (guardStrike=${guardHits})`);

    console.log('SANCTUARY_LURE_OK');
  } finally {
    a.close();
  }
})().catch(e=>{ console.error(e); process.exit(1); });
