/*
 * 城堡门口保安测试：没邀请函者先动手 → 保安警告并打退；离开门口区域后不再追；有邀请函者不被管。
 * 需要先启动临时测试服，并通过 GUARD_TEST_DB 指定其数据库（含 guard 字样）：
 *   GUARD_TEST_DB=/tmp/opencode/castle-guard.db MAGIC_WS_URL=ws://127.0.0.1:8198/ws node tests/castle-guard.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.GUARD_TEST_DB || '';
assert(DB_PATH.includes('guard'), 'refusing non-test DB: ' + DB_PATH);

class Client {
  constructor(label) { this.label = label; this.messages = []; }
  async connect(token) {
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => this.messages.push(JSON.parse(raw)));
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.send({ type: 'hello', token });
    this.session = await this.waitFor(m => m.type === 'session', 'session');
    if (this.session.status === 'need_create') {
      this.send({ type: 'createCharacter', name: this.label, classId: 'card' });
      this.session = await this.waitFor(m => m.type === 'session' && m.status === 'alive', 'created');
    }
    this.id = this.session.identityId;
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  clear() { this.messages.length = 0; }
  char() { return [...this.messages].reverse().find(m => m.type === 'combat')?.character || this.session?.character; }
  latestNpc() { return [...this.messages].reverse().find(m => m.type === 'npcList')?.items || []; }
  async waitFor(pred, label, timeout = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  async move(x, z, rot = 0) { this.send({ type: 'move', x, y: 0, z, rot, moving: false }); await delay(250); }
  async shoot(targetId, fx, fz, dx, dz) {
    const castId = randomUUID();
    this.send({ type: 'cast', castId, weaponId: 'cards', x: fx, y: 2, z: fz, dx, dy: 0, dz });
    await delay(200);
    this.send({ type: 'hitClaim', targetId, weaponId: 'cards', castId });
    await delay(400);
  }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const atkToken = 'cg-atk-' + randomUUID();
  const atk = new Client('惹事君');
  await atk.connect(atkToken);
  const vic = new Client('路人君');
  const vicToken = 'cg-vic-' + randomUUID();
  await vic.connect(vicToken);
  assert.equal(atk.session.character.invite, false, 'attacker starts without invite');

  await atk.move(0, -53);
  await vic.move(0, -56);
  // 新人保护 30 秒：关线清盾后用同一令牌重连（盾清零不靠等 30 秒）
  vic.close(); await delay(500);
  { const db = new Database(DB_PATH); db.exec('UPDATE characters SET shield_until=0'); db.close(); }
  await vic.connect(vicToken);
  await vic.move(0, -56);
  await delay(600);
  atk.clear(); vic.clear();
  await atk.shoot(vic.id, 0, -53, 0, -1);
  const warn = await atk.waitFor(m => m.type === 'notice' && m.text.includes('城堡门口禁止斗殴'), 'gate guard warning');
  console.log('OK 警告:', warn.text);

  let hit = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000 && !hit) {
    hit = atk.msgs?.find?.(m => m.type === 'hit' && String(m.name || '').includes('保安')) ||
      atk.messages.find(m => m.type === 'hit' && String(m.name || '').includes('保安'));
    if (!hit) await delay(250);
  }
  assert(hit, 'gate guard hit the troublemaker');
  assert.equal(hit.dmg, 14, 'gate guard dmg 14, got ' + hit.dmg);
  console.log('OK 门口保安出手:', hit.name, '造成', hit.dmg, '点伤害');

  // 离开门口区域后不再追
  await atk.move(0, -30);
  await delay(700);
  const hpAfterLeave = atk.char().hp;
  atk.messages.length = 0;
  await delay(4200);
  const extra = atk.messages.filter(m => m.type === 'hit' && String(m.name || '').includes('保安'));
  assert.equal(extra.length, 0, 'guards stop chasing after leaving gate area, extra hits=' + extra.length);
  console.log('OK 离开门口区域后保安不再追（血量停在 ' + hpAfterLeave + '）');

  // 引反派到城堡门口：保安也会帮忙打（玩家打一枪拉仇恨后撤到门口）
  let npc=null;
  for(let i=0;i<40&&!npc;i++){ npc=atk.latestNpc().find(n=>n.hostile&&!n.rank&&n.hp>0); if(!npc) await delay(500); }
  assert(npc,'found a raider');
  const npos=()=>atk.latestNpc().find(n=>n.id===npc.id);
  let cur=npos();
  await atk.move(cur.x-3,cur.z,Math.PI/2);
  cur=npos();
  await atk.shoot(npc.id,cur.x-3,cur.z,1,0);
  await atk.move(0,-56);
  atk.messages.length=0;
  const helped=await atk.waitFor(m=>m.type==='guardStrike'&&String(m.from||'').startsWith('gate-guard')&&m.targetId===npc.id,'gate guards help vs raider',30000);
  console.log('OK 引反派到门口，保安出手:',helped.name);

  // 有邀请函者先动手：门口同样制止（在门口打架没有例外）
  atk.close(); await delay(400);
  const db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET invite=1 WHERE identity_id=?').run(atk.id);
  db.close();
  const atk2 = new Client('惹事君');
  await atk2.connect(atkToken);
  assert.equal(atk2.session.character.invite, true, 'seeded invite');
  await atk2.move(0, -53);
  await vic.move(0, -56);
  await delay(600);
  atk2.clear(); vic.clear();
  await atk2.shoot(vic.id, 0, -53, 0, -1);
  const warn2 = await atk2.waitFor(m => m.type === 'notice' && m.text.includes('城堡门口禁止斗殴'), 'invited attacker warned');
  console.log('OK 有邀请函者在门口先动手也会被警告:', warn2.text);
  let hit2=null;
  const t1=Date.now();
  while(Date.now()-t1<15000&&!hit2){ hit2=atk2.messages.find(m=>m.type==='hit'&&String(m.name||'').includes('保安')); if(!hit2) await delay(250); }
  assert(hit2,'gate guards also stop invited attacker at gate');
  console.log('OK 有邀请函者打架也被保安制止:',hit2.name,'造成',hit2.dmg,'点伤害');
  atk2.close(); vic.close();
  console.log('CASTLE_GUARD_OK');
})().catch(err => { console.error(err); process.exit(1); });
