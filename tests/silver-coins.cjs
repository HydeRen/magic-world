/*
 * 资深硬币玩家 / 银币测试：金币换行走与摩根，银币进背包，死亡只掉金币不掉银币。
 * 需要先启动临时测试服，并通过 SILVER_TEST_DB 指定其数据库（含 silver 字样）：
 *   SILVER_TEST_DB=/tmp/opencode/magic-silver-test.db MAGIC_WS_URL=ws://127.0.0.1:8266/ws node tests/silver-coins.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8266/ws';
const DB_PATH = process.env.SILVER_TEST_DB || '';
assert(DB_PATH.includes('silver'), 'refusing non-test DB: ' + DB_PATH);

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
    return this;
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  clear() { this.messages.length = 0; }
  char() { return [...this.messages].reverse().find(m => m.type === 'combat')?.character || this.session?.character; }
  async waitFor(pred, label, timeout = 15000) {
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
  }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const heroToken = 'silver-hero-' + randomUUID();
  const seed = new Client('银币侠');
  await seed.connect(heroToken);
  const heroId = seed.id;
  seed.close();
  await delay(300);
  let db = new Database(DB_PATH);
  db.prepare("UPDATE characters SET gold=10000, silver_json='{\"walking\":0,\"morgan\":0}' WHERE identity_id=?").run(heroId);
  db.close();

  const hero = new Client('银币侠');
  await hero.connect(heroToken);
  assert.equal(hero.char().gold, 10000, 'seeded gold');
  assert.deepEqual(hero.char().silver, { walking: 0, morgan: 0 }, 'new silver wallet starts empty');
  console.log('OK 新角色银币为 0，金币余额从服务端读取');

  // 远离资深硬币玩家不能询价/交易。
  hero.clear();
  hero.send({ type: 'getCoinTrader' });
  const farErr = await hero.waitFor(m => m.type === 'error' && m.code === 'coin', 'far coin trade rejected');
  assert(farErr.message.includes('资深硬币玩家'), 'far message: ' + farErr.message);
  console.log('OK 离开资深硬币玩家太远不能换银币');

  await hero.move(8.2, 60.5);
  const getState = async () => {
    hero.clear();
    hero.send({ type: 'getCoinTrader' });
    return hero.waitFor(m => m.type === 'coinState', 'coinState');
  };
  let state = await getState();
  const coinOf = (s, id) => s.coins.find(c => c.id === id);
  assert.equal(state.coins.length, 2, 'two silver coins listed');
  assert.equal(coinOf(state, 'walking').img, '/walking-coin.jpg');
  assert.equal(coinOf(state, 'morgan').img, '/morgan-coin.jpg');
  assert(coinOf(state, 'walking').price >= 380 && coinOf(state, 'walking').price <= 420, 'walking price near 400: ' + coinOf(state, 'walking').price);
  assert(coinOf(state, 'morgan').price >= 1900 && coinOf(state, 'morgan').price <= 2100, 'morgan price near 2000: ' + coinOf(state, 'morgan').price);
  console.log('OK 行走/摩根都有图和轻微浮动价', coinOf(state, 'walking').price, coinOf(state, 'morgan').price);

  const tradeOnce = async (side, coinId) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const beforeGold = hero.char().gold;
      const st = await getState();
      const coin = coinOf(st, coinId);
      hero.clear();
      hero.send({ type: 'coinTrade', side, coinId, price: coin.price });
      const msg = await hero.waitFor(m =>
        (m.type === 'notice' && (m.text.includes('换到') || m.text.includes('卖出') || m.text.includes('行情变了'))) ||
        (m.type === 'error' && m.code === 'coin'), 'trade result');
      if (msg.type === 'notice' && msg.text.includes('行情变了')) continue;
      return { coin, msg, beforeGold };
    }
    throw new Error('trade kept going stale');
  };

  const buyWalking = await tradeOnce('buy', 'walking');
  assert(buyWalking.msg.text.includes('换到 1 枚行走'), buyWalking.msg.text);
  assert.equal(hero.char().silver.walking, 1, 'walking in backpack');
  assert.equal(hero.char().gold, buyWalking.beforeGold - buyWalking.coin.price, 'paid walking market price');
  console.log('OK 金币换行走，花费', buyWalking.coin.price);

  const buyMorgan = await tradeOnce('buy', 'morgan');
  assert(buyMorgan.msg.text.includes('换到 1 枚摩根'), buyMorgan.msg.text);
  assert.equal(hero.char().silver.morgan, 1, 'morgan in backpack');
  assert.equal(hero.char().gold, buyMorgan.beforeGold - buyMorgan.coin.price, 'paid morgan market price');
  console.log('OK 金币换摩根，花费', buyMorgan.coin.price);

  const sellWalking = await tradeOnce('sell', 'walking');
  assert(sellWalking.msg.text.includes('卖出 1 枚行走'), sellWalking.msg.text);
  assert.equal(hero.char().silver.walking, 0, 'walking sold back');
  assert.equal(hero.char().gold, sellWalking.beforeGold + sellWalking.coin.price, 'received walking sell price');
  console.log('OK 银币可以卖回换金币，售价', sellWalking.coin.price);

  // 余额不够不能买摩根。
  hero.close();
  await delay(300);
  db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET gold=10 WHERE identity_id=?').run(heroId);
  db.close();
  const poor = new Client('银币侠');
  await poor.connect(heroToken);
  await poor.move(8.2, 60.5);
  poor.clear();
  poor.send({ type: 'getCoinTrader' });
  state = await poor.waitFor(m => m.type === 'coinState', 'poor coinState');
  poor.clear();
  poor.send({ type: 'coinTrade', side: 'buy', coinId: 'morgan', price: coinOf(state, 'morgan').price });
  const poorErr = await poor.waitFor(m => m.type === 'error' && m.code === 'coin', 'insufficient gold');
  assert(poorErr.message.includes('金币不够'), poorErr.message);
  assert.equal(poor.char().silver.morgan, 1, 'failed buy does not change silver');
  console.log('OK 金币不够时不能买摩根');

  // 死亡只掉金币，不掉银币。
  const attackerToken = 'silver-attacker-' + randomUUID();
  const atkSeed = new Client('银币靶手');
  await atkSeed.connect(attackerToken);
  const attackerId = atkSeed.id;
  atkSeed.close();
  poor.close();
  await delay(300);
  db = new Database(DB_PATH);
  db.prepare("UPDATE characters SET gold=777, silver_json='{\"walking\":2,\"morgan\":1}', hp=5, shield_until=0, x=24, z=10, state='alive', room='world', hall=0 WHERE identity_id=?").run(heroId);
  db.prepare('UPDATE characters SET gold=0, shield_until=0, hp=100, x=24, z=13, state=\'alive\', room=\'world\', hall=0 WHERE identity_id=?').run(attackerId);
  db.close();

  const victim = new Client('银币侠');
  await victim.connect(heroToken);
  const attacker = new Client('银币靶手');
  await attacker.connect(attackerToken);
  assert.equal(victim.char().gold, 777, 'victim gold before death');
  assert.deepEqual(victim.char().silver, { walking: 2, morgan: 1 }, 'victim silver before death');
  await victim.move(24, 10);
  await attacker.move(24, 13);
  await delay(400);
  victim.clear(); attacker.clear();
  await attacker.shoot(victim.id, 24, 13, 0, -1);
  const death = await victim.waitFor(m => m.type === 'death' && m.victimId === victim.id, 'victim death');
  const dropped = (death.coins || []).reduce((s, c) => s + (c.value || 0), 0);
  assert.equal(dropped, 777, 'all gold dropped on death, got ' + dropped);
  await delay(300);
  assert.equal(victim.char().gold, 0, 'gold cleared on death');
  assert.deepEqual(victim.char().silver, { walking: 2, morgan: 1 }, 'silver not dropped on death');
  db = new Database(DB_PATH, { readonly: true });
  const row = db.prepare('SELECT gold, silver_json FROM characters WHERE identity_id=?').get(heroId);
  db.close();
  assert.equal(row.gold, 0, 'db gold cleared');
  assert.deepEqual(JSON.parse(row.silver_json), { walking: 2, morgan: 1 }, 'db silver persists through death');
  console.log('OK 死亡掉 777 金币，行走×2、摩根×1 留在背包');

  victim.close(); attacker.close();
  console.log('SILVER_OK');
})().catch(err => { console.error(err); process.exit(1); });
