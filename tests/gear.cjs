/*
 * 魔术服饰店装备测试：长袍加血上限（不回满）、帽子减伤、魔术棒加攻击、换装、持久化、远处购买被拒。
 * 需要先启动临时测试服，并通过 GEAR_TEST_DB 指定其数据库（含 gear 字样）：
 *   GEAR_TEST_DB=/tmp/opencode/gear-test.db MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/gear.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.GEAR_TEST_DB || '';
assert(DB_PATH.includes('gear'), 'refusing non-test DB: ' + DB_PATH);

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
  char() {
    return [...this.messages].reverse().find(m => m.type === 'combat')?.character || this.session?.character;
  }
  async waitFor(pred, label, timeout = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  async move(x, z, rot = 0) { this.send({ type: 'move', x, y: 0, z, rot, moving: false }); await delay(200); }
  async shoot(targetId, fx, fz, dx, dz) {
    const castId = randomUUID();
    this.send({ type: 'cast', castId, weaponId: 'cards', x: fx, y: 2, z: fz, dx, dy: 0, dz });
    await delay(200);
    this.send({ type: 'hitClaim', targetId, weaponId: 'cards', castId });
  }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const heroToken = 'gear-hero-' + randomUUID();
  const hero = new Client('装备侠');
  await hero.connect(heroToken);
  const heroId = hero.id;
  hero.close();
  await delay(300);
  const db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET gold=5000 WHERE identity_id=?').run(heroId);
  db.close();

  const h = new Client('装备侠');
  await h.connect(heroToken);
  const victim = new Client('靶子君');
  await victim.connect('gear-victim-' + randomUUID());
  assert.equal(h.char().gold, 5000, 'seeded gold 5000, got ' + h.char().gold);
  assert.equal(h.char().maxHp, 100, 'base maxHp 100 before gear');

  const getGear = async () => {
    h.clear();
    h.send({ type: 'getGear' });
    return h.waitFor(m => m.type === 'gearState', 'gearState');
  };
  const item = (state, id) => state.items.find(i => i.id === id);

  // 远离店门口不能购买。
  h.clear();
  h.send({ type: 'buyGear', itemId: 'robe-star' });
  const farErr = await h.waitFor(m => m.type === 'error' && m.code === 'gear', 'far buy rejected');
  assert(farErr.message.includes('门口'), 'far buy message: ' + farErr.message);
  let state = await getGear();
  assert.equal(item(state, 'robe-star').owned, false, 'not owned after far buy attempt');
  console.log('OK 离店门口购买被拒');

  await h.move(-15, 63);

  // 长袍：买下自动穿，血量上限 +80，当前血量不变（不回满）。
  h.clear();
  h.send({ type: 'buyGear', itemId: 'robe-star' });
  state = await h.waitFor(m => m.type === 'gearState', 'robe bought');
  assert.equal(item(state, 'robe-star').equipped, true, 'robe-star equipped');
  assert.equal(h.char().maxHp, 180, 'robe-star maxHp 180, got ' + h.char().maxHp);
  assert.equal(h.char().hp, 100, 'equipping robe does not heal, got ' + h.char().hp);
  assert.equal(h.char().gold, 4580, 'paid 420, got ' + h.char().gold);
  console.log('OK 星纹法袍：上限 +80 到 180，穿上不回血');

  // 帽子 + 魔术棒买下自动穿。
  h.clear(); h.send({ type: 'buyGear', itemId: 'hat-star' });
  state = await h.waitFor(m => m.type === 'gearState', 'hat bought');
  assert.equal(item(state, 'hat-star').equipped, true, 'hat-star equipped');
  h.clear(); h.send({ type: 'buyGear', itemId: 'wand-star' });
  state = await h.waitFor(m => m.type === 'gearState', 'wand bought');
  assert.equal(item(state, 'wand-star').equipped, true, 'wand-star equipped');
  assert.equal(h.char().gold, 3780, 'paid 420+450+350, got ' + h.char().gold);
  console.log('OK 星纹法帽、星芒法杖买下自动装备');

  // 换装：买粗布长袍自动换下星纹，上限变 120；再换回星纹变 180。
  h.clear(); h.send({ type: 'buyGear', itemId: 'robe-coarse' });
  state = await h.waitFor(m => m.type === 'gearState', 'coarse bought');
  assert.equal(h.char().maxHp, 120, 'coarse robe maxHp 120, got ' + h.char().maxHp);
  h.clear(); h.send({ type: 'equipGear', slot: 'robe', itemId: 'robe-star' });
  state = await h.waitFor(m => m.type === 'gearState', 're-equipped star robe');
  assert.equal(item(state, 'robe-star').equipped, true, 'star robe re-equipped');
  assert.equal(item(state, 'robe-coarse').owned, true, 'coarse still owned');
  assert.equal(h.char().maxHp, 180, 'back to 180, got ' + h.char().maxHp);
  console.log('OK 长袍换装按当前装备结算上限');

  // 帽子减伤 7：靶子普攻 10 应只掉 3（暴击 15 只掉 8）。
  await victim.move(10, 40);
  await h.move(10, 43);
  await delay(2700); // 等出生/重连保护盾过期
  victim.clear(); h.clear();
  await victim.shoot(h.id, 10, 40, 0, 1);
  const taken = await h.waitFor(m => m.type === 'hit' && m.from === victim.id, 'hero hit taken');
  assert(taken.dmg === 3 || taken.dmg === 8, 'hat def 7 reduces 10->3 (crit 15->8), got ' + taken.dmg);
  console.log('OK 星纹法帽减伤 7，实际承受 ' + taken.dmg + ' 点');

  // 魔术棒攻击 +7：装备侠普攻 10 应造成 17（暴击 26）。
  await h.move(10, 40);
  await victim.move(10, 43);
  await delay(300);
  victim.clear();
  await h.shoot(victim.id, 10, 40, 0, 1);
  const dealt = await victim.waitFor(m => m.type === 'hit' && m.from === h.id, 'victim hit');
  assert(dealt.dmg === 17 || dealt.dmg === 26, 'wand atk +7 makes 10->17 (crit 26), got ' + dealt.dmg);
  console.log('OK 星芒法杖攻击 +7，实际造成 ' + dealt.dmg + ' 点');

  // 持久化：重连后已拥有/已装备与属性保留。
  h.close();
  await delay(400);
  const h2 = new Client('装备侠');
  await h2.connect(heroToken);
  assert.equal(h2.session.character.robeId, 'robe-star', 'robe persists');
  assert.equal(h2.session.character.hatId, 'hat-star', 'hat persists');
  assert.equal(h2.session.character.wandId, 'wand-star', 'wand persists');
  assert.equal(h2.session.character.maxHp, 180, 'robe hp bonus persists');
  console.log('OK 装备拥有与穿戴重连后保留');
  h2.close(); victim.close();
  console.log('GEAR_OK');
})().catch(err => { console.error(err); process.exit(1); });
