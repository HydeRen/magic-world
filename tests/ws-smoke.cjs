/*
 * WebSocket 冒烟测试：需要先用一个临时测试数据库启动服务器。
 * 示例：MAGIC_DB_PATH=/tmp/magic-test.sqlite ./start.sh
 *       MAGIC_DB_PATH=/tmp/magic-test.sqlite node tests/ws-smoke.cjs
 * 注意：脚本会创建测试角色，不要对正式数据库运行。
 */
const WebSocket = require('ws');
const crypto = require('crypto');
const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const RUN = crypto.randomUUID();
const TOKEN_A = 'smoke-a-' + RUN;
const TOKEN_B = 'smoke-b-' + RUN;

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class Client {
  constructor(name){ this.label=name; this.messages=[]; this.waiters=[]; this.ws=null; this.session=null; this.combat=null; this.death=null; this.errors=[]; }
  async connect(token, recoveryCode){
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => {
      let msg; try{ msg=JSON.parse(raw); }catch{ return; }
      this.messages.push(msg);
      if(msg.type==='session') this.session=msg;
      if(msg.type==='combat') this.combat=msg.character;
      if(msg.type==='death') this.death=msg;
      if(msg.type==='error') this.errors.push(msg);
      this.waiters = this.waiters.filter(w => {
        let ok=false; try{ ok=w.pred(msg); }catch{}
        if(ok){ clearTimeout(w.timer); w.resolve(msg); return false; }
        return true;
      });
    });
    await new Promise((res,rej)=>{ this.ws.once('open',res); this.ws.once('error',rej); });
    this.send({type:'hello', token, ...(recoveryCode?{recoveryCode}:{})});
  }
  send(obj){ this.ws.send(JSON.stringify(obj)); }
  waitFor(pred, timeout=8000, label='message'){
    const found = [...this.messages].reverse().find(m=>{ try{return pred(m);}catch{return false;} });
    if(found) return Promise.resolve(found);
    return new Promise((resolve,reject)=>{
      const w={pred,resolve,timer:setTimeout(()=>{ this.waiters=this.waiters.filter(x=>x!==w); reject(new Error(this.label+' timeout waiting '+label)); },timeout)};
      this.waiters.push(w);
    });
  }
  async waitSession(status, timeout=8000){ return this.waitFor(m=>m.type==='session'&&m.status===status, timeout, 'session '+status); }
  close(){ try{this.ws&&this.ws.close();}catch{} }
}
function assert(cond,msg){ if(!cond) throw new Error('ASSERT FAIL: '+msg); console.log('OK',msg); }
(async()=>{
  const a=new Client('A'), b=new Client('B');
  try{
    await a.connect(TOKEN_A);
    let sa=await a.waitSession('need_create');
    assert(/^[A-Z0-9-]{14}$/.test(sa.recoveryCode||''), 'A recovery code issued '+sa.recoveryCode);
    const aRecovery=sa.recoveryCode;
    a.send({type:'createCharacter',name:'测试甲',color:0x6d4fa3,classId:'stage'});
    sa=await a.waitSession('alive');
    assert(sa.character.hp===140 && sa.character.gold===50, 'A created stage 140hp/50g');

    await b.connect(TOKEN_B);
    let sb=await b.waitSession('need_create');
    b.send({type:'createCharacter',name:'测试乙',color:0x2f6fd0,classId:'escape'});
    sb=await b.waitSession('alive');
    const bId=sb.identityId;
    assert(sb.character.hp===90, 'B created escape 90hp');

    b.send({type:'move',x:0,y:0,z:31,rot:Math.PI,moving:false});
    a.send({type:'move',x:0,y:0,z:28,rot:0,moving:false});
    await sleep(2300); // 等待出生保护盾结束再对射

    // nine card hits: 90 -> 0（含 0.5 秒公共冷却和飞行时间）
    for(let i=0;i<9;i++){
      const castId=crypto.randomUUID();
      a.send({type:'cast',castId,weaponId:'cards',x:0,y:2,z:28,dx:0,dy:0.04,dz:1});
      if(i===0) await b.waitFor(m=>m.type==='cast'&&m.from===a.session.identityId,3000,'cast relay');
      await sleep(160);
      a.send({type:'hitClaim',targetId:bId,weaponId:'cards',castId});
      await sleep(540);
    }
    const death=await b.waitFor(m=>m.type==='death'&&m.victimId===bId,5000,'B death');
    assert(death.coins.length===5 && death.coins.every(c=>c.value===10), 'B death drops all 50 gold as 5 coins x10');
    await sleep(200);
    assert(a.combat && a.combat.gold===150 && a.combat.kills===1, `killer reward gold=150 kills=1 (got ${a.combat&&a.combat.gold}/${a.combat&&a.combat.kills})`);
    assert(b.combat && b.combat.dead && b.combat.gold===0, 'victim dead gold cleared to 0');

    // B disconnects while dead, reconnects: must still be dead, cannot bypass by refresh.
    b.close(); await sleep(200);
    const b2=new Client('B2');
    await b2.connect(TOKEN_B);
    const sbDead=await b2.waitSession('dead');
    assert(sbDead.character.dead===true, 'reconnect during death wait still dead');
    const respawn=await b2.waitFor(m=>m.type==='respawn',15000,'respawn');
    assert(respawn.hp===90, 'respawn restores full hp for escape class');
    assert(b2.combat && b2.combat.name==='测试乙' && b2.combat.gold===0 && b2.combat.weaponId==='cards', 'respawn keeps the same character, gold stays cleared');
    assert(respawn.x===0 && respawn.z===28, 'respawn returns to the spawn point');
    // 从出生点走回死亡点，把自己掉的 5 枚金币捡回来。
    for(const coin of death.coins){
      b2.send({type:'move',x:coin.x,y:0,z:coin.z,rot:0,moving:false});
      await sleep(120);
      b2.send({type:'pickup',itemId:coin.id});
      await sleep(120);
    }
    const sb2={character:b2.combat};
    assert(sb2.character.name==='测试乙' && sb2.character.hp===90, 'same character after respawn');

    // Pick an available ambient item from this session, so repeated runs do not depend on amb-0 being free.
    const pickupList=await b2.waitFor(m=>m.type==='pickups'&&m.items?.some(it=>it.ambient),3000,'ambient pickups');
    const ambient=pickupList.items.find(it=>it.ambient);
    assert(!!ambient, 'ambient pickup available for smoke test');
    b2.send({type:'move',x:ambient.x,y:0,z:ambient.z,rot:0,moving:false});
    await sleep(150);
    b2.send({type:'pickup',itemId:ambient.id});
    await sleep(250);
    assert(b2.combat && b2.combat.gold===60, `ambient coin +10 => 60 (got ${b2.combat&&b2.combat.gold})`);

    // The former storefront is no longer in shopping range.
    b2.send({type:'move',x:6.4,y:0,z:5,rot:0,moving:false});
    b2.send({type:'buy',act:'potion'});
    await b2.waitFor(m=>m.type==='error'&&m.code==='shop',3000,'shop distance error');
    assert(b2.combat.gold===60, 'failed shop attempt did not deduct');

    // Move to shop front and buy potion.
    b2.send({type:'move',x:0,y:0,z:63,rot:0,moving:false});
    await sleep(150);
    b2.send({type:'buy',act:'potion'});
    await b2.waitFor(m=>m.type==='shopResult'&&m.act==='potion',3000,'buy potion');
    assert(b2.combat.gold===20 && b2.combat.potions===1, `potion bought gold=20 potions=1 (got ${b2.combat&&b2.combat.gold}/${b2.combat&&b2.combat.potions})`);

    // Disconnect/reconnect same token restores.
    b2.close(); await sleep(200);
    const b3=new Client('B3');
    await b3.connect(TOKEN_B);
    const sb3=await b3.waitSession('alive');
    assert(sb3.character.gold===20 && sb3.character.potions===1 && sb3.character.name==='测试乙', 'reconnect restores saved character');

    // Model the browser flow: its first automatic hello creates a temporary identity,
    // then entering a recovery code on that same connection rebinds it to A.
    a.close(); await sleep(200);
    const a2=new Client('A2');
    const TOKEN_A_RECOVERY='smoke-a-recovery-' + RUN;
    await a2.connect(TOKEN_A_RECOVERY);
    await a2.waitSession('need_create');
    a2.send({type:'hello',token:TOKEN_A_RECOVERY,recoveryCode:aRecovery});
    const sa2=await a2.waitSession('alive');
    assert(sa2.character.name==='测试甲' && sa2.character.gold===150, 'recovery code restores A character');
    a2.send({type:'getRecoveryCode'});
    const rotated=await a2.waitFor(m=>m.type==='recoveryCode',3000,'recovery code rotation');
    assert(/^[A-Z0-9-]{14}$/.test(rotated.code), 'authenticated recovery code can be reissued');

    b3.close(); a2.close();
    console.log('ALL_WS_TESTS_OK');
  } catch(e){
    console.error(e && e.stack || e);
    console.log('A messages tail', JSON.stringify(a.messages.slice(-8)));
    console.log('B messages tail', JSON.stringify(b.messages.slice(-8)));
    try{a.close();}catch{} try{b.close();}catch{}
    process.exit(1);
  }
})();
