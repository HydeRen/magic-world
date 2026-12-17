/*
 * 服务器权威命中判定测试：射程、朝向、遮挡、飞行时间、成功命中。
 * 只对临时测试服运行：
 *   MAGIC_WS_URL=ws://127.0.0.1:8161/ws node tests/aim.cjs
 */
const WebSocket = require('ws');
const crypto = require('crypto');
const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const RUN = crypto.randomUUID();
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Client {
  constructor(name){ this.label=name; this.name=name; this.messages=[]; this.session=null; this.hp=null; }
  async connect(token){
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw=>{
      let m; try{ m=JSON.parse(raw); }catch{ return; }
      this.messages.push(m);
      if(m.type==='session') this.session=m;
      if(m.type==='combat') this.hp=m.character.hp;
      if(m.type==='hit') this.hp=m.hp;
    });
    await new Promise((res,rej)=>{ this.ws.once('open',res); this.ws.once('error',rej); });
    this.send({type:'hello',token});
    await this.waitFor(m=>m.type==='session','session');
    if(this.session.status==='need_create'){
      this.send({type:'createCharacter',name:this.name,classId:'card'});
      await this.waitFor(m=>m.type==='session'&&m.status==='alive','created');
    }
  }
  send(obj){ this.ws.send(JSON.stringify(obj)); }
  waitFor(pred, label='message', timeout=5000){
    const hit=[...this.messages].reverse().find(m=>{try{return pred(m);}catch{return false;}});
    if(hit) return Promise.resolve(hit);
    return new Promise((resolve,reject)=>{
      const t=setInterval(()=>{
        const m=[...this.messages].reverse().find(x=>{try{return pred(x);}catch{return false;}});
        if(m){ clearInterval(t); resolve(m); }
      },20);
      setTimeout(()=>{ clearInterval(t); reject(new Error(this.label+' timeout: '+label)); },timeout);
    });
  }
  clear(){ this.messages.length=0; }
  close(){ try{this.ws&&this.ws.close();}catch{} }
}
function ok(msg){ console.log('OK',msg); }

(async()=>{
  const a=new Client('A'), b=new Client('B');
  try{
    await a.connect('aim-a-'+RUN);
    await b.connect('aim-b-'+RUN);
    a.send({type:'squad',op:'mode',mode:'all'});
    const bId=b.session.identityId;
    const maxHp=b.session.character.maxHp;

    const move=async(p,x,z)=>{ p.send({type:'move',x,y:0,z,rot:0,moving:false}); await sleep(120); };

    // 出生保护盾 2.3 秒
    await move(a,10,40); await move(b,10,43);
    await sleep(2400);

    // 1) 正常命中：正前方 3 米
    a.clear(); b.clear(); b.hp=maxHp;
    let castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:10,y:2,z:40,dx:0,dy:0,dz:1});
    await sleep(200);
    a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
    const hit=await b.waitFor(m=>m.type==='hit'&&m.from===a.session.identityId,'successful hit');
    if(hit.dmg!==10 && hit.dmg!==15) throw new Error('ASSERT FAIL: damage '+hit.dmg);
    ok(`正前方命中 dmg=${hit.dmg}${hit.crit?' 暴击':''}`);
    await sleep(600);

    // 2) 背对目标：B 在身后，仍朝 +z 施法
    await move(a,10,40); await move(b,10,37);
    await sleep(200); a.clear();
    castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:10,y:2,z:40,dx:0,dy:0,dz:1});
    await sleep(200);
    a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
    const back=await a.waitFor(m=>m.type==='error'&&m.code==='hit','facing reject');
    if(!/没有对准/.test(back.message)) throw new Error('ASSERT FAIL: '+back.message);
    ok('背对目标被拒绝');

    // 3) 超出武器射程：飞牌 30 米，目标 35 米
    await move(a,10,40); await move(b,10,75);
    await sleep(200); a.clear();
    castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:10,y:2,z:40,dx:0,dy:0,dz:1});
    await sleep(300);
    a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
    const far=await a.waitFor(m=>m.type==='error'&&m.code==='hit','range reject');
    if(!/距离太远/.test(far.message)) throw new Error('ASSERT FAIL: '+far.message);
    ok('超射程被拒绝');

    // 4) 隔喷泉：从 (0,-12) 朝 +z 打 (0,12)，直线穿过喷泉
    await move(a,0,-12); await move(b,0,12);
    await sleep(200); a.clear();
    castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:0,y:2,z:-12,dx:0,dy:0,dz:1});
    await sleep(300);
    a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
    const blocked=await a.waitFor(m=>m.type==='error'&&m.code==='hit','sight reject');
    if(!/建筑挡住/.test(blocked.message)) throw new Error('ASSERT FAIL: '+blocked.message);
    ok('喷泉遮挡被拒绝');

    // 5) 飞行时间：24 米外立即声明命中，应静默丢弃
    await move(a,20,30); await move(b,20,6);
    await sleep(200); b.clear(); a.clear();
    castId=crypto.randomUUID();
    a.send({type:'cast',castId,weaponId:'cards',x:20,y:2,z:30,dx:0,dy:0,dz:-1});
    a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
    await sleep(500);
    if(b.messages.some(m=>m.type==='hit')) throw new Error('ASSERT FAIL: too-early hit accepted');
    ok('飞行时间不足被静默丢弃');

    console.log('AIM_AUTHORITY_OK');
  } finally {
    a.close(); b.close();
  }
})().catch(e=>{ console.error(e); process.exit(1); });
