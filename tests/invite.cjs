/*
 * 城堡邀请函测试：无邀请函进不了研讨厅；找两位不同魔术师要推荐信（随机给）；守门人兑换后进门。
 * 需要先启动临时测试服，并通过 INVITE_TEST_DB 指定其数据库（含 invite 字样）：
 *   INVITE_TEST_DB=/tmp/opencode/invite-test.db MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/invite.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.INVITE_TEST_DB || '';
assert(DB_PATH.includes('invite'), 'refusing non-test DB: ' + DB_PATH);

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
  char() {
    return [...this.messages].reverse().find(m => m.type === 'combat')?.character || this.session?.character;
  }
  async waitFor(pred, label, timeout = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  async move(x, z) { this.send({ type: 'move', x, y: 0, z, rot: 0, moving: false }); await delay(250); }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const token = 'invite-' + randomUUID();
  const p = new Client('访客君');
  await p.connect(token);
  assert.equal(p.session.character.invite, false, 'new character has no invite');
  assert.equal(p.session.character.letters, 0, 'new character has no letters');
  console.log('OK 新角色无邀请函、无推荐信');

  // 无邀请函进不了研讨厅。
  p.messages.length = 0;
  await p.move(0, -58);
  p.send({ type: 'door', enter: true, room: 'hall' });
  const denied = await p.waitFor(m => m.type === 'error' && m.code === 'door', 'denied at door');
  assert(denied.message.includes('邀请函'), 'denied message: ' + denied.message);
  console.log('OK 无邀请函被城堡门口挡下');

  // 守门人处兑换：推荐信不够时被拒。
  p.messages.length = 0;
  await p.move(2, -60);
  p.send({ type: 'exchangeInvite' });
  const notEnough = await p.waitFor(m => m.type === 'notice' && m.text.includes('推荐信还不够'), 'not enough letters');
  console.log('OK', notEnough.text);

  // 找魔术师要推荐信（商场三位轮流问，随机给；被拒后冷却 8 秒）
  const fans = [
    { id: 'cards', x: -5, z: 62 },
    { id: 'coin', x: 5, z: 62 },
    { id: 'fan', x: -6, z: 68 },
  ];
  const deadline = Date.now() + 150000;
  let fi = 0;
  while ((p.char()?.letters || 0) < 2 && Date.now() < deadline) {
    const f = fans[fi++ % fans.length];
    if ((p.char()?.letterFrom || []).includes(f.id)) continue;
    await p.move(f.x, f.z);
    p.messages.length = 0;
    p.send({ type: 'askLetter', npcId: f.id });
    const r = await p.waitFor(m => m.type === 'letterResult' && m.npcId === f.id, 'letter result ' + f.id, 8000).catch(() => null);
    if (r) console.log(r.ok ? 'OK 拿到推荐信：' + r.text : '被拒：' + r.text);
    await delay(900);
  }
  assert.equal(p.char().letters, 2, 'got 2 letters, got ' + p.char().letters);
  assert.equal(new Set(p.char().letterFrom).size, 2, 'letters from two different magicians: ' + JSON.stringify(p.char().letterFrom));
  console.log('OK 集齐两封不同魔术师的推荐信:', JSON.stringify(p.char().letterFrom));

  // 守门人兑换邀请函。
  p.messages.length = 0;
  await p.move(2, -60);
  p.send({ type: 'exchangeInvite' });
  await p.waitFor(m => m.type === 'notice' && m.text.includes('邀请函给你'), 'exchanged');
  assert.equal(p.char().invite, true, 'invite granted');
  assert.equal(p.char().letters, 0, 'letters consumed');
  console.log('OK 守门人处兑换邀请函成功');

  // 拿邀请函进研讨厅。
  p.messages.length = 0;
  await p.move(0, -58);
  p.send({ type: 'door', enter: true, room: 'hall' });
  const inside = await p.waitFor(m => m.type === 'session' && m.character?.room === 'hall', 'entered hall');
  assert.equal(inside.character.room, 'hall', 'entered hall with invite');
  console.log('OK 持.invitation 进入研讨厅（room=hall）'.replace('.invitation', '邀请函'));

  // 持久化：重连后邀请函保留。
  p.close();
  await delay(400);
  const p2 = new Client('访客君');
  await p2.connect(token);
  assert.equal(p2.session.character.invite, true, 'invite persists after reconnect');
  console.log('OK 邀请函重连后保留');
  p2.close();
  console.log('INVITE_OK');
})().catch(err => { console.error(err); process.exit(1); });
