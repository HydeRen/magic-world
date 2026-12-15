/*
 * 等级系统测试：击杀/探索给经验、升级回满并成长、玩家击杀防互刷、存档保留等级。
 * 需要先启动临时测试服，并通过 LEVEL_TEST_DB 指定其数据库（含 level 字样）：
 *   LEVEL_TEST_DB=/tmp/opencode/level-test.db MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/level.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.LEVEL_TEST_DB || '';
assert(DB_PATH.includes('level'), 'refusing non-test DB: ' + DB_PATH);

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
    const c = [...this.messages].reverse().find(m => m.type === 'combat')?.character;
    return c || this.session?.character;
  }
  xp() { return this.char()?.xp ?? 0; }
  level() { return this.char()?.level ?? 1; }
  async waitFor(pred, label, timeout = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  async waitVal(fn, expected, label, timeout = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (fn() === expected) return;
      await delay(50);
    }
    throw new Error(this.label + ' timeout: ' + label + ' (now ' + fn() + ', want ' + expected + ')');
  }
  async move(x, z, rot = 0) { this.send({ type: 'move', x, y: 0, z, rot, moving: false }); await delay(180); }
  async shoot(targetId, fx, fz, dx, dz) {
    const castId = randomUUID();
    this.send({ type: 'cast', castId, weaponId: 'cards', x: fx, y: 2, z: fz, dx, dy: 0, dz });
    await delay(200);
    this.send({ type: 'hitClaim', targetId, weaponId: 'cards', castId });
    await delay(450);
  }
  close() { try { this.ws.close(); } catch {} }
}

async function killPlayer(attacker, victim) {
  victim.clear();
  for (let i = 0; i < 30; i++) {
    if (victim.messages.some(m => m.type === 'death' && m.victimId === victim.id)) return;
    await attacker.shoot(victim.id, 10, 40, 0, 1);
  }
  throw new Error('player kill loop exhausted');
}

async function killNpc(attacker) {
  const deadline = Date.now() + 30000;
  let npcId = null;
  while (Date.now() < deadline && !npcId) {
    const list = [...attacker.messages].reverse().find(m => m.type === 'npcList')?.items || [];
    const n = list.find(n => n.hostile && !n.rank && n.hp > 0);
    if (n) npcId = n.id;
    else await delay(300);
  }
  assert(npcId, 'a normal raider exists');
  for (let i = 0; i < 40; i++) {
    const list = [...attacker.messages].reverse().find(m => m.type === 'npcList')?.items || [];
    const n = list.find(n => n.id === npcId);
    if (!n || !(n.hp > 0)) return; // dead and removed from active list
    await attacker.move(n.x - 3, n.z, Math.PI / 2);
    await attacker.shoot(npcId, n.x - 3, n.z, 1, 0);
  }
  throw new Error('npc kill loop exhausted');
}

(async () => {
  const run = randomUUID().slice(0, 6);
  const heroToken = 'level-hero-' + randomUUID();
  const hero = new Client('等级侠');
  await hero.connect(heroToken);
  const victim = new Client('陪练君');
  await victim.connect('level-victim-' + randomUUID());

  assert.equal(hero.session.character.level, 1, 'new character level 1');
  assert.equal(hero.session.character.xp, 0, 'new character xp 0');
  assert.equal(hero.session.character.maxHp, 100, 'card base hp 100');
  console.log('OK 新角色 1 级、0 经验、基础血量 100');

  // 探索发现：商店 +5、城堡 +10，累计 15 正好升 2 级并回满成长血量。
  await hero.move(0, 66);
  await hero.waitFor(m => m.type === 'notice' && m.text.includes('发现培根魔术'), 'shop discovery');
  await hero.waitVal(() => hero.xp(), 5, 'shop xp');
  await hero.move(0, -66);
  await hero.waitFor(m => m.type === 'notice' && m.text.includes('发现魔术城堡'), 'castle discovery');
  const up = await hero.waitFor(m => m.type === 'levelUp' && m.level === 2, 'level up to 2');
  assert.equal(up.maxHp, 106, 'level2 card maxHp 106, got ' + up.maxHp);
  await hero.waitVal(() => hero.level(), 2, 'level 2 in combat');
  assert.equal(hero.char().hp, 106, 'level up heals to full new maxHp, got ' + hero.char().hp);
  console.log('OK 探索发现给经验，累计 15 升到 2 级并回满（上限 106）');

  // 重复踩同一地标不再给经验。
  await hero.move(20, 40);
  await hero.move(0, 66);
  await delay(600);
  assert.equal(hero.xp(), 15, 'rediscovery grants no xp, got ' + hero.xp());
  assert.equal(hero.messages.filter(m => m.type === 'notice' && m.text.includes('发现培根魔术')).length, 1, 'discovery notice once');
  console.log('OK 重复探索同一地标不重复给经验');

  // 击杀普通盗晶团 +10 经验。
  await killNpc(hero);
  await hero.waitVal(() => hero.xp(), 25, 'npc kill xp');
  console.log('OK 击杀普通敌人 +10 经验（累计 25）');

  // 击杀玩家 +15 经验、+100 金币、击杀数 +1。
  await hero.move(10, 40);
  await victim.move(10, 43);
  const goldBefore = hero.char().gold;
  await killPlayer(hero, victim);
  await hero.waitVal(() => hero.xp(), 40, 'pvp kill xp');
  assert.equal(hero.char().gold, goldBefore + 100, 'pvp kill gold +100');
  assert.equal(hero.char().kills, 1, 'kills 1');
  console.log('OK 击杀玩家 +15 经验、+100 金币（累计 40）');

  // 防互刷：10 分钟内再杀同一目标不给经验（金币照常）。
  await victim.waitFor(m => m.type === 'combat' && !m.character.dead && m.character.hp >= 100, 'victim revived', 25000);
  await hero.move(10, 40);
  await victim.move(10, 43);
  await delay(2700); // 复活保护盾
  await killPlayer(hero, victim);
  await delay(800);
  assert.equal(hero.xp(), 40, 'second kill same victim within window grants no xp, got ' + hero.xp());
  assert.equal(hero.char().kills, 2, 'kills still counted');
  console.log('OK 同一目标短期重复击杀不再给经验');

  // 等级存档：重连恢复等级/经验/成长上限。
  hero.close();
  await delay(400);
  const hero2 = new Client('等级侠');
  await hero2.connect(heroToken);
  assert.equal(hero2.session.character.level, 3, 'level persists (xp 40 = level 3 threshold): ' + hero2.session.character.level);
  assert.equal(hero2.session.character.xp, 40, 'xp persists: ' + hero2.session.character.xp);
  assert.equal(hero2.session.character.maxHp, 111, 'grown maxHp persists: ' + hero2.session.character.maxHp);
  console.log('OK 等级/经验/成长上限重连后保留');
  hero2.close();
  victim.close();
  console.log('LEVEL_OK');
})().catch(err => { console.error(err); process.exit(1); });
