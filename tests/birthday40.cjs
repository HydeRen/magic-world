/*
 * 胖虎四十岁整合庆典测试：双主线状态、B线筹备闭环、房间进度与开场。
 * 需要先启动临时测试服，并通过 BIRTHDAY_TEST_DB 指定其数据库（含 birthday 字样）：
 *   BIRTHDAY_TEST_DB=/tmp/opencode/magic-birthday-test.db MAGIC_WS_URL=ws://127.0.0.1:8270/ws node tests/birthday40.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8270/ws';
const DB_PATH = process.env.BIRTHDAY_TEST_DB || '';
assert(DB_PATH.includes('birthday'), 'refusing non-test DB: ' + DB_PATH);

const CLEAN = [[-60,7],[-68,-9],[-78,8],[-72,-12],[-58,-6],[-80,10]];
const MICE = [[-80.5,-1.2],[-78.8,-7.6],[-77,-8],[-79,-5],[-74.3,6.5]];
const STALLS = { veg: [120,86], meat: [128,93], cake: [136,99] };

class Client {
  constructor(label) { this.label = label; this.messages = []; this.pos = { x: 0, z: 28 }; }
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
    this.initialQuest = await this.waitFor(m => m.type === 'questState', 'initial questState', 8000).catch(() => null);
    return this;
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  clear() { this.messages.length = 0; }
  char() { return [...this.messages].reverse().find(m => m.type === 'combat')?.character || this.session?.character; }
  questLine(id) {
    const q = [...this.messages].reverse().find(m => m.type === 'questState');
    return (q || this.initialQuest)?.lines?.[id] || this.char()?.quests?.[id];
  }
  room() {
    const q = [...this.messages].reverse().find(m => m.type === 'questState' || m.type === 'partyState');
    return q?.room || this.initialQuest?.room || this.char()?.roomParty;
  }
  latestNpc(id) {
    const lists = this.messages.filter(m => m.type === 'npcList');
    for (let i = lists.length - 1; i >= 0; i--) {
      const n = (lists[i].items || []).find(x => x.id === id);
      if (n) return n;
    }
    return null;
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
  async move(x, z, rot = 0) {
    this.pos = { x, z };
    this.send({ type: 'move', x, y: 0, z, rot, moving: false });
    await delay(250);
  }
  async quest(lineId, action, extra = {}) {
    this.clear();
    this.send({ type: 'questInteract', lineId, action, ...extra });
    return this.waitFor(m => m.type === 'questState' || m.type === 'notice' || (m.type === 'error' && m.code === 'quest'), 'quest ' + action);
  }
  async questOk(lineId, action, extra, noticeText) {
    const msg = await this.quest(lineId, action, extra);
    assert.equal(msg.type, 'notice', action + ' should succeed: ' + JSON.stringify(msg));
    if (noticeText) assert(msg.text.includes(noticeText), action + ' notice includes ' + noticeText + ', got ' + msg.text);
    return msg;
  }
  async shootNpc(id) {
    const n = this.latestNpc(id);
    assert(n && n.hp > 0, 'npc alive ' + id + ': ' + JSON.stringify(n));
    const dx = n.x - this.pos.x, dz = n.z - this.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const castId = randomUUID();
    this.send({ type: 'cast', castId, weaponId: 'cards', x: this.pos.x, y: 2, z: this.pos.z, dx: dx / len, dy: 0, dz: dz / len });
    await delay(220);
    this.send({ type: 'hitClaim', targetId: id, weaponId: 'cards', castId });
    await delay(650);
  }
  close() { try { this.ws.close(); } catch {} }
}

(async () => {
  const token = 'birthday-hero-' + randomUUID();
  const seed = new Client('庆典侠');
  await seed.connect(token);
  const heroId = seed.id;
  seed.close();
  await delay(300);
  let db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET gold=2000, shield_until=0 WHERE identity_id=?').run(heroId);
  db.close();

  const hero = new Client('庆典侠');
  await hero.connect(token);
  assert.equal(hero.questLine('party')?.step, 0, 'party starts at accept');
  assert.equal(hero.questLine('card40')?.step, 0, 'card40 starts at invite');
  assert.equal(hero.room()?.phase, 'prep', 'room starts in prep');
  console.log('OK 双主线初始状态与房间状态同步');

  // A线接单：露娜有三个候选点，逐个试到成功为止。
  let acceptedCard = false;
  for (const [x, z] of [[-7,6],[-8,2],[-7,-5]]) {
    await hero.move(x, z);
    const msg = await hero.quest('card40', 'accept');
    if (msg.type === 'notice' && msg.text.includes('收下第40张盖牌')) { acceptedCard = true; break; }
  }
  assert(acceptedCard, 'card40 accept at Luna spot');
  assert.equal(hero.questLine('card40')?.step, 1, 'card40 advanced to cards');
  console.log('OK 第40张牌主线接单');

  // B线接单。
  await hero.move(-50, -8);
  await hero.questOk('party', 'accept', {}, '领到筹备单');
  assert.equal(hero.questLine('party')?.current?.id, 'clean', 'party advanced to clean');
  console.log('OK 给胖虎办场大的接单');

  // 打扫前3处个人步，房间先记住这3处。
  for (const id of [0, 1, 2]) {
    await hero.move(CLEAN[id][0], CLEAN[id][1]);
    const msg = await hero.quest('party', 'clean', { id });
    assert(msg.type === 'notice', 'clean ' + id + ' notice: ' + JSON.stringify(msg));
  }
  assert.equal(hero.questLine('party')?.current?.id, 'mice', 'clean step complete');
  assert((hero.room()?.clean || []).length >= 3, 'room clean recorded');
  console.log('OK 打扫个人步与房间进度');

  // 抓鼠前3处。
  for (const id of [0, 1, 2]) {
    await hero.move(MICE[id][0], MICE[id][1]);
    const msg = await hero.quest('party', 'mice', { id });
    assert(msg.type === 'notice', 'mice ' + id + ' notice: ' + JSON.stringify(msg));
  }
  assert.equal(hero.questLine('party')?.current?.id, 'thief', 'mice step complete');
  console.log('OK 抓鼠个人步与房间进度');

  // 打走三只小贼（现有盗晶团框架下的派对小贼）。
  await hero.move(-45, 0);
  for (let i = 0; i < 70 && hero.questLine('party')?.current?.id === 'thief'; i++) {
    const thieves = ['party-thief-0', 'party-thief-1', 'party-thief-2']
      .map(id => hero.latestNpc(id)).filter(n => n && n.hp > 0);
    if (!thieves.length) { await delay(600); continue; }
    thieves.sort((a, b) => Math.hypot(a.x - hero.pos.x, a.z - hero.pos.z) - Math.hypot(b.x - hero.pos.x, b.z - hero.pos.z));
    const t = thieves[0];
    await hero.move(t.x, t.z);
    // 站到离目标约 6 米外射击：先退开一点再打，避免贴脸被打死。
    const dx = t.x - hero.pos.x, dz = t.z - hero.pos.z, len = Math.hypot(dx, dz) || 1;
    hero.pos = { x: t.x - dx / len * 6, z: t.z - dz / len * 6 };
    hero.send({ type: 'move', x: hero.pos.x, y: 0, z: hero.pos.z, rot: Math.atan2(dx, dz), moving: false });
    await delay(180);
    await hero.shootNpc(t.id);
    const st = hero.questLine('party');
    if (st?.current?.id !== 'thief') break;
    if ((hero.char()?.hp || 100) < 35) {
      hero.send({ type: 'potion' });
      await delay(400);
    }
  }
  assert.equal(hero.questLine('party')?.current?.id, 'market', 'thief step complete: ' + JSON.stringify(hero.questLine('party')));
  assert((hero.room()?.thiefKills || 0) >= 3, 'room thief kills recorded');
  console.log('OK 打走小偷个人步与房间安全进度');

  // 菜市场采购三样。
  for (const [itemId, [x, z]] of Object.entries(STALLS)) {
    await hero.move(x, z);
    const msg = await hero.quest('party', 'buy', { itemId });
    assert.equal(msg.type, 'notice', 'buy ' + itemId + ': ' + JSON.stringify(msg));
  }
  assert.equal(hero.questLine('party')?.current?.id, 'deliver', 'market step complete');
  console.log('OK 菜市场采购');

  // 送回后场。
  await hero.move(-74.3, 3.6);
  await hero.questOk('party', 'deliver', {}, '食材送到后场了');
  assert.equal(hero.questLine('party')?.current?.id, 'grill', 'deliver step complete');
  assert.equal(hero.room()?.food?.cake > 0, true, 'room cake stock recorded');
  console.log('OK 食材送回后场，房间库存增加');

  // 烤串个人步2次。
  await hero.move(-76.5, 0);
  const grill1 = await hero.quest('party', 'grill');
  assert(grill1.type === 'questState' || grill1.type === 'notice', 'first grill syncs: ' + JSON.stringify(grill1.type));
  await delay(2600);
  await hero.questOk('party', 'grill', {}, '烤好一批');
  assert.equal(hero.questLine('party')?.current?.id, 'open', 'grill step complete');
  console.log('OK 烤串个人步完成');

  // 单人补齐房间剩余：再清3处、再抓2处老鼠、再烤1批。
  for (const id of [3, 4, 5]) {
    await hero.move(CLEAN[id][0], CLEAN[id][1]);
    await hero.quest('party', 'clean', { id });
  }
  for (const id of [3, 4]) {
    await hero.move(MICE[id][0], MICE[id][1]);
    await hero.quest('party', 'mice', { id });
  }
  await hero.move(-76.5, 0);
  await delay(2600);
  await hero.questOk('party', 'grill', {}, '又烤好一批');
  assert.equal(hero.room()?.ready, true, 'room ready: ' + JSON.stringify(hero.room()));
  console.log('OK 单人补齐房间进度后派对 READY');

  // 开场。
  await hero.move(-64, 0);
  await hero.questOk('party', 'open', {}, '你参加了派对开场');
  assert.equal(hero.room()?.phase, 'open', 'room phase open');
  assert.equal(hero.questLine('party')?.done, true, 'party line done');
  console.log('OK 派对开场，房间进入 open');

  // A线揭晓步：把卡线推到最后一步后验证 reveal。
  hero.close();
  await delay(300);
  db = new Database(DB_PATH);
  const row = db.prepare('SELECT quest_json FROM characters WHERE identity_id=?').get(heroId);
  const q = JSON.parse(row.quest_json || '{}');
  q.lines = q.lines || {};
  q.lines.card40 = { ...(q.lines.card40 || {}), step: 5, count: 0, flags: q.lines.card40?.flags || {} };
  db.prepare('UPDATE characters SET quest_json=?, shield_until=0 WHERE identity_id=?').run(JSON.stringify(q), heroId);
  db.close();
  const again = new Client('庆典侠');
  await again.connect(token);
  await again.move(-64, 0);
  await again.questOk('card40', 'reveal', {}, '第40张牌揭晓');
  assert.equal(again.questLine('card40')?.done, true, 'card40 reveal complete');
  console.log('OK 第40张牌揭晓步可完成');

  // 支线：试衣间的秘密（服饰店门口接单 -> 试穿 -> 鞠躬）。
  await again.move(-15, 63);
  await again.questOk('sideDress', 'accept', {}, '接下支线');
  await again.questOk('sideDress', 'tryOn', {}, '这件很衬你');
  await again.questOk('sideDress', 'bow', {}, '鞠躬收场');
  assert.equal(again.questLine('sideDress')?.done, true, 'sideDress done');
  console.log('OK 支线·试衣间的秘密完成');

  // 支线：开错的箱子（岔路口接单 -> 打箱子 -> 找领位员）。
  await again.move(0, -50);
  await again.questOk('sideBox', 'accept', {}, '接下支线');
  for (const npcId of ['side-box-0', 'side-box-1', 'side-usher']) {
    await again.waitFor(m => m.type === 'npcList' && m.items.some(n => n.id === npcId && n.hp > 0), 'spawn ' + npcId, 12000);
    for (let attempt = 0; attempt < 40; attempt++) {
      const lists = again.messages.filter(m => m.type === 'npcList');
      const newest = lists[lists.length - 1];
      const n = newest?.items?.find(x => x.id === npcId);
      if (!n || n.hp <= 0) break;
      const dx = n.x - again.pos.x, dz = n.z - again.pos.z, len = Math.hypot(dx, dz) || 1;
      again.pos = { x: n.x - dx / len * 6, z: n.z - dz / len * 6 };
      again.send({ type: 'move', x: again.pos.x, y: 0, z: again.pos.z, rot: Math.atan2(dx, dz), moving: false });
      await delay(180);
      await again.shootNpc(npcId);
    }
    const lists = again.messages.filter(m => m.type === 'npcList');
    const newest = lists[lists.length - 1];
    const check = newest?.items?.find(x => x.id === npcId);
    assert(!check || check.hp <= 0, npcId + ' defeated');
  }
  assert.equal(again.questLine('sideBox')?.done, true, 'sideBox done: ' + JSON.stringify(again.questLine('sideBox')));
  console.log('OK 支线·开错的箱子完成');

  // 重连持久化。
  again.close();
  await delay(300);
  const third = new Client('庆典侠');
  await third.connect(token);
  assert.equal(third.questLine('party')?.done, true, 'party completion persists');
  assert.equal(third.questLine('card40')?.done, true, 'card40 completion persists');
  assert.equal(third.questLine('sideDress')?.done, true, 'sideDress completion persists');
  assert.equal(third.questLine('sideBox')?.done, true, 'sideBox completion persists');
  assert.equal(third.room()?.phase, 'open', 'room open phase persists');
  console.log('OK 双主线完成状态与房间开场状态重连后保留');
  third.close();
  console.log('BIRTHDAY40_OK');
})().catch(err => { console.error(err); process.exit(1); });
