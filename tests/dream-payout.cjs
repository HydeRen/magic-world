/*
 * 造梦工厂分成测试：啊Force教学每卖出一个给“造梦工厂”角色 +5000 金币。
 * 验证：卖家离线时记账 + 入账，上线逐笔弹提示；卖家在线时即时到账。
 * 需要先启动临时测试服，并通过 DREAM_TEST_DB 指定其数据库（仅限临时库）：
 *   DREAM_TEST_DB=/tmp/opencode/dream-payout.db MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/dream-payout.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8180/ws';
const DB_PATH = process.env.DREAM_TEST_DB || '';
assert(DB_PATH.includes('dream-payout'), 'refusing non-test DB: ' + DB_PATH);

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
  async waitFor(pred, label, timeout = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  gold() { return this.messages.filter(m => m.type === 'combat').at(-1)?.character?.gold ?? this.session?.character?.gold; }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const sellerToken = 'dream-seller-' + randomUUID();
  const buyerToken = 'dream-buyer-' + randomUUID();

  const seller0 = new Client('造梦工厂');
  await seller0.connect(sellerToken);
  const sellerId = seller0.id;
  seller0.close();
  const buyer0 = new Client('买家君');
  await buyer0.connect(buyerToken);
  const buyerId = buyer0.id;
  buyer0.close();
  await delay(400);

  const db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET gold=20000 WHERE identity_id=?').run(buyerId);
  db.close();

  const buyer = new Client('买家君');
  await buyer.connect(buyerToken);
  assert.equal(buyer.gold(), 20000, 'buyer seeded with 20000 gold, got ' + buyer.gold());
  await delay(2400);
  buyer.send({ type: 'move', x: 13.5, y: 0, z: 64.5, rot: 0, moving: false });
  await delay(250);
  buyer.send({ type: 'buyDream' });
  await buyer.waitFor(m => m.type === 'dreamState' && m.bought, 'bought');
  assert.equal(buyer.gold(), 10000, 'buyer paid 10000, left ' + buyer.gold());
  console.log('OK 离线卖家时买断成功');

  const db2 = new Database(DB_PATH, { readonly: true });
  const srow = db2.prepare('SELECT gold FROM characters WHERE identity_id=?').get(sellerId);
  const prow = db2.prepare('SELECT pending FROM dream_payouts WHERE identity_id=?').get(sellerId);
  db2.close();
  assert.equal(srow.gold, 5050, 'seller credited 5000 offline (50 start + 5000), got ' + srow.gold);
  assert.equal(prow.pending, 1, 'one pending payout notice queued, got ' + JSON.stringify(prow));
  console.log('OK 离线记账：+5000 已入账，待提醒 1 笔');

  const seller = new Client('造梦工厂');
  await seller.connect(sellerToken);
  const notice = await seller.waitFor(m => m.type === 'notice' && m.text.includes('卖出一个'), 'login payout notice');
  assert(notice.text.includes('+5000'), 'notice mentions +5000: ' + notice.text);
  assert.equal(seller.session.character.gold, 5050, 'seller gold on login 5050, got ' + seller.session.character.gold);
  console.log('OK 上线补弹提示：' + notice.text);

  // 第二单：卖家在线时即时到账（买家已拥有，换新买家）
  const buyer2Token = 'dream-buyer2-' + randomUUID();
  const buyer2 = new Client('买家二号');
  await buyer2.connect(buyer2Token);
  const buyer2Id = buyer2.id;
  buyer2.close();
  await delay(300);
  const db3 = new Database(DB_PATH);
  db3.prepare('UPDATE characters SET gold=20000 WHERE identity_id=?').run(buyer2Id);
  db3.close();
  const buyer2b = new Client('买家二号');
  await buyer2b.connect(buyer2Token);
  assert.equal(buyer2b.gold(), 20000, 'buyer2 seeded 20000, got ' + buyer2b.gold());
  await delay(2400);
  buyer2b.send({ type: 'move', x: 13.5, y: 0, z: 64.5, rot: 0, moving: false });
  await delay(250);
  const noticesBefore = seller.messages.filter(m => m.type === 'notice' && m.text.includes('卖出一个')).length;
  buyer2b.send({ type: 'buyDream' });
  await buyer2b.waitFor(m => m.type === 'dreamState' && m.bought, 'buyer2 bought');
  const instant = await seller.waitFor(
    m => m.type === 'notice' && m.text.includes('卖出一个') &&
      seller.messages.filter(x => x.type === 'notice' && x.text.includes('卖出一个')).length > noticesBefore,
    'instant payout notice');
  assert(instant.text.includes('+5000'), 'instant notice +5000');
  const sellerGold = seller.messages.filter(m => m.type === 'combat').at(-1)?.character?.gold;
  assert.equal(sellerGold, 10050, 'seller gold after second sale 10050, got ' + sellerGold);
  console.log('OK 在线即时到账：再卖出一个，余额 ' + sellerGold);

  buyer.close(); buyer2b.close(); seller.close();
  console.log('DREAM_PAYOUT_OK');
})().catch(err => { console.error(err); process.exit(1); });
