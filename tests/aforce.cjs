/*
 * 特殊技能「啊Force」+ 多特殊技能槽测试：
 * - 买过啊Force教学（含老买家）自动拥有 aforce；没买的人没有。
 * - 啊Force：15 米内所有角色（男女）定身 5 秒、无伤害、各自自动说「之前没这么多啊」、CD 20 秒。
 * - 同一角色可同时拥有嘲讽 + 啊Force，各自独立冷却（嘲讽打完 CD 时啊Force 仍可放）。
 * 仅对临时测试服运行：
 *   AFORCE_DB=/tmp/opencode/aforce.db MAGIC_WS_URL=ws://127.0.0.1:8228/ws node tests/aforce.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.AFORCE_DB || '';
assert(DB_PATH.includes('aforce'), 'refusing non-test DB: ' + DB_PATH);
const RUN = randomUUID().slice(0, 6);

class Client {
  constructor(label, token) { this.label = label; this.token = token; this.messages = []; }
  async connect() {
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => this.messages.push(JSON.parse(raw)));
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.send({ type: 'hello', token: this.token });
    this.session = await this.waitFor(m => m.type === 'session', 'session');
    if (this.session.status === 'need_create') {
      this.send({ type: 'createCharacter', name: this.label, classId: 'card', gender: this.gender || 'male' });
      this.session = await this.waitFor(m => m.type === 'session' && m.status === 'alive', 'alive');
    }
    this.id = this.session.identityId;
    return this;
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  async waitFor(pred, label, timeout = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  clear() { this.messages.length = 0; }
  close() { try { this.ws.close(); } catch {} }
}
const comb = c => [...c.messages].reverse().find(m => m.type === 'combat')?.character;
const cnt = (c, pred) => c.messages.filter(pred).length;

(async () => {
  const db = new Database(DB_PATH);
  const tokA = 'af-a-' + randomUUID(), tokB = 'af-b-' + randomUUID(), tokC = 'af-c-' + randomUUID(), tokD = 'af-d-' + randomUUID(), tokN = 'af-n-' + randomUUID();
  const A0 = new Client('啊Force君' + RUN, tokA); A0.gender = 'female'; await A0.connect();
  const B0 = new Client('男路人' + RUN, tokB); B0.gender = 'male'; await B0.connect();
  const C0 = new Client('女路人' + RUN, tokC); C0.gender = 'female'; await C0.connect();
  const D0 = new Client('远处男' + RUN, tokD); D0.gender = 'male'; await D0.connect();
  const N0 = new Client('没买君' + RUN, tokN); N0.gender = 'male'; await N0.connect();
  const ids = { A: A0.id, B: B0.id, C: C0.id, D: D0.id, N: N0.id };
  for (const x of [A0, B0, C0, D0, N0]) x.close();
  await delay(500);
  // A：老买家（直接授课记录）+ 已有嘲讽（多槽位）；N：没买
  db.exec('UPDATE characters SET shield_until=0');
  db.prepare('INSERT OR IGNORE INTO dream_lessons VALUES(?,?)').run(ids.A, Date.now() - 1000);
  db.prepare("UPDATE characters SET special_skill='taunt' WHERE identity_id=?").run(ids.A);
  const A = new Client('啊Force君' + RUN, tokA); A.gender = 'female'; await A.connect();
  const B = new Client('男路人' + RUN, tokB); B.gender = 'male'; await B.connect();
  const C = new Client('女路人' + RUN, tokC); C.gender = 'female'; await C.connect();
  const D = new Client('远处男' + RUN, tokD); D.gender = 'male'; await D.connect();
  const N = new Client('没买君' + RUN, tokN); N.gender = 'male'; await N.connect();
  const aSpecials = A.session.character.mySpecials || [];
  assert(aSpecials.includes('aforce'), 'old buyer auto-has aforce on hello, got ' + JSON.stringify(aSpecials));
  assert(aSpecials.includes('taunt'), 'taunt still present (multi-slot), got ' + JSON.stringify(aSpecials));
  assert(!((N.session.character.mySpecials || []).includes('aforce')), 'non-buyer has no aforce');
  console.log('OK 老买家上线自动解锁啊Force；多特殊技能可同时持有（嘲讽 + 啊Force）');

  // 站位：A(0,28) B(5,28) C(2,28) D(16,28)；N 远离
  A.send({ type: 'move', x: -30, y: 0, z: 28, rot: 0, moving: false });
  B.send({ type: 'move', x: -25, y: 0, z: 28, rot: 0, moving: false });
  C.send({ type: 'move', x: -28, y: 0, z: 28, rot: 0, moving: false });
  D.send({ type: 'move', x: -13, y: 0, z: 28, rot: 0, moving: false });
  N.send({ type: 'move', x: 100, y: 0, z: 90, rot: 0, moving: false });
  await delay(2400);
  for (const x of [A, B, C, D, N]) x.clear();

  // ---- 啊Force：全范围定身、无伤害、被害者自动发言 ----
  A.send({type:'squad',op:'mode',mode:'all'});
  A.send({ type: 'special', skillId: 'aforce' });
  const cast = await A.waitFor(m => m.type === 'specialSkill' && m.id === 'aforce', 'aforce cast');
  assert.equal(cast.cd, 20000, 'aforce cd 20s');
  const hitB = await B.waitFor(m => m.type === 'hit' && m.weaponId === 'aforce', 'B stunned');
  assert.equal(hitB.dmg, 0, 'aforce deals no damage');
  assert(Number.isFinite(hitB.stunnedUntil), 'stun deadline sent');
  await C.waitFor(m => m.type === 'hit' && m.weaponId === 'aforce', 'C (female) also stunned');
  await delay(300);
  assert.equal(cnt(D, m => m.type === 'hit' && m.weaponId === 'aforce'), 0, 'out-of-range D not stunned');
  assert.equal(cnt(N, m => m.type === 'hit' && m.weaponId === 'aforce'), 0, 'far N not stunned');
  assert.equal(comb(B).hp, 100, 'B hp unchanged');
  // 被定者自己也收到 victimShout；A 在全场收到 B 的发言广播
  await B.waitFor(m => m.type === 'victimShout' && m.text === '之前没这么多啊', 'B victimShout');
  await A.waitFor(m => m.type === 'chat' && m.from === B.id && m.text === '之前没这么多啊', 'A hears B line');
  await C.waitFor(m => m.type === 'victimShout' && m.text === '之前没这么多啊', 'C victimShout');
  console.log('OK 啊Force 定住 15 米内所有人（含女性）、无伤害；被定者自动说「之前没这么多啊」');

  // ---- 定身期间不能移动，还能聊天 ----
  B.send({ type: 'move', x: -60, y: 0, z: 28, rot: 0, moving: false });
  B.send({ type: 'chat', text: '我被啊Force定住了' });
  await A.waitFor(m => m.type === 'chat' && m.from === B.id && m.text === '我被啊Force定住了', 'B can chat while stunned');
  await delay(400);
  const snapB = [...A.messages].reverse().find(m => m.type === 'snapshot')?.players.find(p => p.id === B.id);
  assert(snapB && Math.abs(snapB.x + 25) < 0.2, 'stunned B did not move');
  console.log('OK 被啊Force定住时移动被拒、聊天正常');

  // ---- CD：啊Force 20 秒内再按无效；但嘲讽独立 CD，立刻就能放 ----
  const castsBefore = cnt(A, m => m.type === 'specialSkill' && m.id === 'aforce');
  A.send({ type: 'special', skillId: 'aforce' });
  await delay(350);
  assert.equal(cnt(A, m => m.type === 'specialSkill' && m.id === 'aforce'), castsBefore, 'aforce 20s CD blocks recast');
  A.send({ type: 'special', skillId: 'taunt' });
  await A.waitFor(m => m.type === 'specialSkill' && m.id === 'taunt', 'taunt independent CD');
  await B.waitFor(m => m.type === 'hit' && m.weaponId === 'taunt', 'taunt still hits B independently');
  console.log('OK 啊Force 20 秒 CD 与嘲讽 5 秒 CD 互不干扰，可连续放不同特殊技能');

  // ---- 没买的人放不出啊Force ----
  N.send({ type: 'move', x: -29, y: 0, z: 28, rot: 0, moving: false });
  await delay(300);
  N.clear();
  N.send({ type: 'special', skillId: 'aforce' });
  await delay(400);
  assert.equal(cnt(N, m => m.type === 'specialSkill' && m.id === 'aforce'), 0, 'non-buyer cannot cast aforce');
  assert(N.messages.some(m => m.type === 'error' && m.code === 'special'), 'non-buyer gets special error');
  console.log('OK 未购买者放不出啊Force');

  for (const x of [A, B, C, D, N]) x.close();
  db.close();
  console.log('AFORCE_OK');
})().catch(err => { console.error(err); process.exit(1); });
