/*
 * 安全区/新人保护/医院测试：
 * - 出生点安全区内玩家不受伤害（护盾+安全区双重）；离开后主动打人取消保护；回到安全区重新受保护。
 * - 反派被引到出生点附近时不会进入安全区。
 * - 奥莱医院护士会跑出来治疗受伤玩家；奥莱内死亡在医院门口复活。
 * - 死亡记录落库（victim/attacker/weapon）。
 * 仅对临时测试服运行：
 *   SAFETY_DB=/tmp/opencode/safety-zones.db MAGIC_WS_URL=ws://127.0.0.1:8236/ws node tests/safety-zones.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.SAFETY_DB || '';
assert(DB_PATH.includes('safety-zones'), 'refusing non-test DB: ' + DB_PATH);
const RUN = randomUUID().slice(0, 6);

class Client {
  constructor(label, token, classId = 'card', gender = 'male') { this.label = label; this.token = token; this.classId = classId; this.gender = gender; this.messages = []; }
  async connect() {
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => this.messages.push(JSON.parse(raw)));
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.send({ type: 'hello', token: this.token });
    this.session = await this.waitFor(m => m.type === 'session', 'session');
    if (this.session.status === 'need_create') {
      this.send({ type: 'createCharacter', name: this.label, classId: this.classId, gender: this.gender });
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
  move(x, z, rot = 0) { this.send({ type: 'move', x, y: 0, z, rot, moving: false }); }
}
const comb = c => [...c.messages].reverse().find(m => m.type === 'combat')?.character;
async function hitOnce(attacker, targetId, dx, dz, waitMs = 500) {
  const castId = 'sz-' + randomUUID();
  attacker.send({ type: 'cast', castId, weaponId: 'cards', x: 0, y: 2, z: 0, dx, dy: 0.04, dz });
  await delay(waitMs);
  attacker.send({ type: 'hitClaim', targetId, castId });
  await delay(350);
}
const inSafe = (x, z) => Math.hypot(x, z - 28) <= 15 || Math.hypot(x, z) <= 12;

(async () => {
  const mk = (label, classId = 'card') => new Client(label + RUN, 'sz-' + randomUUID(), classId).connect();
  const A = await mk('新人');        // 保持护盾（不给它清盾）
  let B = await mk('打手');          // 清盾
  let C = await mk('靶子');          // 清盾
  let D = await mk('逃脱客', 'escape'); // 清盾 + 低血（奥莱死亡复活测试）
  let E = await mk('补刀人');        // 清盾
  let N = await mk('伤员');          // 清盾 + 低血（护士治疗测试）
  const ids = { B: B.id, C: C.id, D: D.id, E: E.id, N: N.id };
  for (const x of [B, C, D, E, N]) x.close();
  await delay(700);
  const db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET shield_until=0 WHERE identity_id IN (?,?,?,?,?)').run(ids.B, ids.C, ids.D, ids.E, ids.N);
  db.prepare('UPDATE characters SET hp=30 WHERE identity_id=?').run(ids.N);
  db.prepare('UPDATE characters SET hp=8 WHERE identity_id=?').run(ids.D);
  const rejoin = async (old) => { const c = new Client(old.label, old.token, old.classId, old.gender); await c.connect(); return c; };
  B = await rejoin(B); C = await rejoin(C); D = await rejoin(D); E = await rejoin(E); N = await rejoin(N);
  await delay(400);

  // 1) 安全区+护盾：B 在区外打区内（出生点）的 A，A 不掉血
  B.move(0, 44, Math.PI);
  await delay(400);
  A.clear(); B.clear();
  await hitOnce(B, A.id, 0, -1);
  assert.equal(comb(A)?.hp ?? 100, 100, 'A in spawn safe zone takes no damage');
  console.log('OK 出生点安全区：区外攻击区内新人无伤害');

  // 2) 离开安全区后主动打人 → 取消保护；再被打掉血
  A.move(0, 44);
  C.move(0, 50);
  await delay(400);
  A.clear(); B.clear(); C.clear();
  await hitOnce(A, C.id, 0, 1);
  const cHp = comb(C)?.hp;
  assert(Number.isFinite(cHp) && cHp < 100, 'A (leaving zone) can damage C outside, hp=' + cHp);
  B.move(5, 44);
  await delay(300);
  A.clear();
  await hitOnce(B, A.id, -1, 0);
  const aHp = comb(A)?.hp;
  assert(Number.isFinite(aHp) && aHp < 100, 'A shield cancelled after attacking, hp=' + aHp);
  console.log('OK 主动打人取消新人保护；离开安全区后可被击伤');

  // 3) 回到安全区重新受保护
  A.move(0, 28);
  await delay(400);
  A.clear(); B.clear();
  await hitOnce(B, A.id, 0, -1, 600);
  const aHp2 = comb(A)?.hp;
  assert(aHp2 === undefined || aHp2 === aHp, 'back in safe zone A takes no further damage (hp ' + aHp2 + ' vs ' + aHp + ')');
  console.log('OK 回到安全区重新受保护');

  // 4) 反派不会进入安全区（尽力引怪：攻击靠近的反派后躲进出生点观察）
  let raiderId = null;
  const spot = { x: 12, z: -20 };
  B.move(spot.x, spot.z);
  const tSeek = Date.now();
  while (Date.now() - tSeek < 25000 && !raiderId) {
    const list = [...B.messages].reverse().find(m => m.type === 'npcList')?.items || [];
    const cand = list.find(n => n.hostile && n.hp > 0 && Math.hypot(n.x - spot.x, n.z - spot.z) < 28 && !inSafe(n.x, n.z));
    if (cand) raiderId = cand.id;
    else await delay(500);
  }
  if (raiderId) {
    const cur = [...B.messages].reverse().find(m => m.type === 'npcList')?.items.find(n => n.id === raiderId);
    const ang = Math.atan2(cur.x - spot.x, cur.z - spot.z);
    const aggroCast = 'sz-aggro-' + randomUUID();
    B.send({ type: 'cast', castId: aggroCast, weaponId: 'cards', x: spot.x, y: 2, z: spot.z, dx: Math.sin(ang), dy: 0.04, dz: Math.cos(ang) });
    await delay(400);
    B.send({ type: 'hitClaim', targetId: raiderId, castId: aggroCast });
    B.move(0, 28);
    await delay(12000);
    const intrusions = [];
    for (const m of B.messages) {
      if (m.type !== 'npcList') continue;
      const n = m.items.find(x => x.id === raiderId);
      if (n && inSafe(n.x, n.z)) intrusions.push({ x: n.x, z: n.z });
    }
    assert.equal(intrusions.length, 0, 'raider never entered safe zone: ' + JSON.stringify(intrusions.slice(0, 3)));
    console.log('OK 反派被引入出生点时停在安全区外');
  } else {
    console.log('WARN 未找到可引的反派，跳过安全区入侵断言（手动复测）');
  }

  // 5) 医院护士治疗奥莱受伤玩家
  N.move(30, 58);
  await delay(300);
  N.clear();
  const tNurse = Date.now();
  let healed = false;
  while (Date.now() - tNurse < 12000 && !healed) {
    const hp = comb(N)?.hp;
    if (Number.isFinite(hp) && hp > 55) healed = true;
    else await delay(300);
  }
  assert(healed, 'nurse healed outlet patient above 55, hp=' + comb(N)?.hp);
  console.log('OK 奥莱医院护士跑出治疗伤员（30 → 55+）');

  // 6) 奥莱内死亡 → 在医院复活；死亡记录落库
  D.move(20, 58);
  E.move(20, 52);
  await delay(600);
  D.clear(); E.clear();
  await hitOnce(E, D.id, 0, 1, 400);
  const deathMsg = await D.waitFor(m => m.type === 'combat' && m.character.dead, 'D died', 8000).catch(() => null);
  assert(deathMsg, 'D died in outlet');
  const respawn = await D.waitFor(m => m.type === 'respawn', 'D respawned', 15000);
  assert(Math.hypot(respawn.x - 40, respawn.z - 64) < 2.5, 'respawn at hospital door, got ' + respawn.x + ',' + respawn.z);
  await delay(400);
  const dch = comb(D);
  assert(dch && dch.hp > 0, 'D alive after hospital respawn');
  const rec = db.prepare('SELECT * FROM death_records WHERE victim_id=? ORDER BY id DESC LIMIT 1').get(D.id);
  assert(rec, 'death record exists');
  assert.equal(rec.attacker_id, E.id, 'death record attacker');
  assert(rec.weapon_id, 'death record weapon recorded: ' + rec.weapon_id);
  console.log('OK 奥莱死亡在医院复活；死亡记录落库（凶手/武器可查）');

  for (const x of [A, B, C, D, E, N]) x.close();
  db.close();
  console.log('SAFETY_ZONES_OK');
})().catch(err => { console.error(err); process.exit(1); });
