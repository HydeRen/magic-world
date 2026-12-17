/*
 * 职业技能测试（战士/法师/道士新四技能）：
 * - 战士：开扇正面 180°+3s CD、拉牌拉至面前 2 米、强选下次攻击 300%
 * - 法师：射牌单体锁定、出鸽砸锁定目标头顶、火盆准星半径 2 持续灼烧、雪花纸目标头顶半径 3
 * - 道士：通灵灵体攻击/跟随/停止三形态、催眠 5 秒（概率）被打醒
 * 仅对临时测试服运行：
 *   CLASS_DB=/tmp/opencode/class-skills.db MAGIC_WS_URL=ws://127.0.0.1:8230/ws node tests/class-skills.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.CLASS_DB || '';
assert(DB_PATH.includes('class-skills'), 'refusing non-test DB: ' + DB_PATH);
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
const latestHp = c => { const ch = comb(c); return ch ? ch.hp : null; };
const cnt = (c, pred) => c.messages.filter(pred).length;
async function normalHit(attacker, target, atkRot = 0) {
  const castId = 't-' + randomUUID();
  attacker.send({ type: 'cast', castId, weaponId: 'cards', x: Math.sin(atkRot) * 0 + 0, y: 2, z: 0, dx: Math.sin(atkRot), dy: 0.04, dz: Math.cos(atkRot) });
  await delay(220);
  attacker.send({ type: 'hitClaim', targetId: target.id, castId });
  await delay(250);
}

(async () => {
  const mk = (label, classId, gender) => new Client(label + RUN, 'cs-' + randomUUID(), classId, gender).connect();
  let W = await mk('战士', 'card');
  let F1 = await mk('扇正', 'card');
  let F2 = await mk('扇侧', 'card');
  let F3 = await mk('扇背', 'card');
  let P1 = await mk('被拉', 'card');
  let FT = await mk('强选靶', 'card');
  let S = await mk('法师', 'stage');
  let T1 = await mk('鸽靶', 'card');
  let T2 = await mk('雪溅', 'card');
  let T3 = await mk('火盆靶', 'card');
  let T4 = await mk('盆外', 'card');
  let M = await mk('道士', 'mentalist');
  let M2 = await mk('道士二', 'mentalist');
  let M3 = await mk('道士三', 'mentalist');
  let V = await mk('催眠靶', 'card');

  // 站位（全部朝 +z，rot=0 → fx=0,fz=1）。新人保护 30 秒会挡测试伤害：
  // 先关线清盾（同 token 重连），再重新站位。
  for (const x of [W, F1, F2, F3, P1, FT, S, T1, T2, T3, T4, M, M2, M3, V]) x.close();
  await delay(700);
  {
    const Database = require('better-sqlite3');
    const db2 = new Database(DB_PATH);
    db2.exec('UPDATE characters SET shield_until=0');
    db2.close();
  }
  const rejoin = async (old) => { const c = new Client(old.label, old.token, old.classId, old.gender); await c.connect(); return c; };
  W = await rejoin(W); F1 = await rejoin(F1); F2 = await rejoin(F2); F3 = await rejoin(F3);
  P1 = await rejoin(P1); FT = await rejoin(FT); S = await rejoin(S); T1 = await rejoin(T1);
  T2 = await rejoin(T2); T3 = await rejoin(T3); T4 = await rejoin(T4); M = await rejoin(M);
  M2 = await rejoin(M2); M3 = await rejoin(M3); V = await rejoin(V);
  W.move(-30, 28); F1.move(-30, 33); F2.move(-25, 28); F3.move(-30, 23);
  P1.move(-30, 48); FT.move(-30, 35);
  S.move(-24, 8); T1.move(-24, 15); T2.move(-22, 15); T3.move(-24, 22); T4.move(-24, 30);
  for(const p of [W,S,M,M2,M3])p.send({type:'squad',op:'mode',mode:'all'});
  M.move(-44, 8); M2.move(-42, 8); M3.move(-40, 8); V.move(-42, 15);
  await delay(500);
  for (const x of [W, F1, F2, F3, P1, FT, S, T1, T2, T3, T4, M, M2, M3, V]) x.clear();

  // ---- 战士：开扇 180° ----
  W.send({ type: 'skill', skillId: 'fan', angle: 0 });
  await W.waitFor(m => m.type === 'classSkill' && m.id === 'fan', 'fan cast');
  await F1.waitFor(m => m.type === 'hit' && m.weaponId === 'fan', 'F1 fan hit');
  await F2.waitFor(m => m.type === 'hit' && m.weaponId === 'fan', 'F2 fan hit (side = 180 edge)');
  await delay(300);
  assert.equal(cnt(F3, m => m.type === 'hit' && m.weaponId === 'fan'), 0, 'behind F3 not hit');
  assert(latestHp(F1) <= 70, 'F1 took >=30 fan dmg');
  console.log('OK 战士开扇正面 180°（正前/侧面命中，身后不中）');

  // 开扇 CD 3 秒
  W.send({ type: 'skill', skillId: 'fan', angle: 0 });
  await delay(400);
  assert.equal(cnt(W, m => m.type === 'classSkill' && m.id === 'fan'), 1, 'fan 3s CD blocks recast');
  await delay(2900);
  W.send({ type: 'skill', skillId: 'fan', angle: 0 });
  await W.waitFor(m => m.type === 'classSkill' && m.id === 'fan' && cnt(W, x => x.type === 'classSkill' && x.id === 'fan') >= 2, 'fan after CD');
  console.log('OK 开扇 3 秒冷却');

  // ---- 战士：拉牌（远程距离内拉到面前 2 米；先把其他人移出锥度，只留 P1 在正前方）----
  F1.move(40, 20); F2.move(50, 20); FT.move(-30, 10); P1.move(-30, 48); await delay(1100);
  P1.clear();
  W.send({ type: 'skill', skillId: 'pull', angle: 0 });
  await P1.waitFor(m => m.type === 'relocate', 'pulled relocate');
  const rel = [...P1.messages].reverse().find(m => m.type === 'relocate');
  assert(Math.abs(rel.z - 30) < 0.6 && Math.abs(rel.x + 30) < 0.6, 'pulled to front 2m (-30,30), got ' + rel.x + ',' + rel.z);
  console.log('OK 战士拉牌：20 米外敌人拉到面前 2 米');

  // ---- 战士：强选（下次攻击 300%）----
  FT.move(-30, 35); await delay(300);
  const ftBefore = 100;
  W.send({ type: 'skill', skillId: 'forced', angle: 0 });
  await delay(300);
  await normalHit(W, FT, 0);
  const ftAfter = comb(FT)?.hp;
  assert(Number.isFinite(ftAfter) && ftBefore - ftAfter >= 30, 'forced next hit >=30 dmg, hp=' + ftAfter);
  console.log('OK 战士强选：下一次攻击 300%（伤害至少 30）');

  // ---- 法师：射牌 + 出鸽 ----
  await delay(700);
  S.send({ type: 'skill', skillId: 'shootCard', angle: 0 });
  await T1.waitFor(m => m.type === 'hit' && m.weaponId === 'shootCard', 'shootCard hit');
  const hpAfterShoot = comb(T1).hp;
  assert(100 - hpAfterShoot >= 18, 'shootCard dmg >= ~20, hp=' + hpAfterShoot);
  await delay(800);
  S.send({ type: 'skill', skillId: 'dove', angle: 0 });
  await T1.waitFor(m => m.type === 'hit' && m.weaponId === 'dove', 'dove hit');
  const hpAfterDove = comb(T1).hp;
  assert(hpAfterShoot - hpAfterDove >= 30, 'dove dmg >= ~33, drop=' + (hpAfterShoot - hpAfterDove));
  console.log('OK 法师射牌单体 + 出鸽砸锁定目标');

  // ---- 法师：雪花纸（目标头顶半径 3）----
  T2.clear(); T3.clear();
  await delay(800);
  S.send({ type: 'skill', skillId: 'snowfall', angle: 0 });
  await T1.waitFor(m => m.type === 'hit' && m.weaponId === 'snowfall', 'snow T1');
  await T2.waitFor(m => m.type === 'hit' && m.weaponId === 'snowfall', 'snow T2 (in radius)');
  await delay(300);
  assert.equal(cnt(T3, m => m.type === 'hit' && m.weaponId === 'snowfall'), 0, 'T3 outside radius not hit');
  console.log('OK 法师雪花纸：目标头顶半径 3 米群体（近的入、远的不入）');

  // ---- 法师：火盆（准星半径 2 持续灼烧）----
  T3.clear(); T4.clear();
  await delay(800);
  S.send({ type: 'skill', skillId: 'bonfire', angle: 0, aimX: -24, aimZ: 22 });
  await delay(2400);
  const t3hp = comb(T3)?.hp;
  assert(Number.isFinite(t3hp) && t3hp <= 84, 'bonfire ticks burn T3, hp=' + t3hp);
  assert.equal(cnt(T4, m => m.type === 'hit' && m.weaponId === 'bonfire'), 0, 'T4 outside bonfire not burned');
  console.log('OK 法师火盆：准星半径 2 持续灼烧，范围外不烧');

  // ---- 道士：通灵灵体三形态 ----
  M.move(-44, 8); V.move(-42, 15); await delay(300);
  M.clear(); V.clear();
  M.send({ type: 'skill', skillId: 'summon', angle: 0, mode: 'attack' });
  await M.waitFor(m => m.type === 'spirits' && m.spirits.some(s => s.ownerId === M.id && s.mode === 'attack'), 'spirit attack mode');
  // M 普攻 V（V 在 (40,35)，M 在 (38,28)；等过召唤的公共冷却再出手）
  await delay(800);
  const angMV = Math.atan2(-42 - -44, 15 - 8);
  const spCast = 'sp-' + randomUUID();
  M.send({ type: 'cast', castId: spCast, weaponId: 'cards', x: -44, y: 2, z: 8, dx: Math.sin(angMV), dy: 0.04, dz: Math.cos(angMV) });
  await delay(260);
  M.send({ type: 'hitClaim', targetId: V.id, castId: spCast });
  await V.waitFor(m => m.type === 'hit' && m.weaponId === 'spirit', 'spirit attacks master target', 8000);
  console.log('OK 道士通灵：attack 模式灵体自动打主人的目标');
  // follow / stop 形态
  await delay(700);
  M.send({ type: 'skill', skillId: 'summon', angle: 0, mode: 'follow' });
  await M.waitFor(m => m.type === 'spirits' && m.spirits.some(s => s.ownerId === M.id && s.mode === 'follow'), 'spirit follow');
  await delay(1200);
  const followPos = [...M.messages].reverse().find(m => m.type === 'spirits')?.spirits.find(s => s.ownerId === M.id);
  assert(followPos && Math.hypot(followPos.x + 44, followPos.z - 8) < 5, 'follow spirit near owner');
  M.send({ type: 'skill', skillId: 'summon', angle: 0, mode: 'stop' });
  await M.waitFor(m => m.type === 'spirits' && m.spirits.some(s => s.ownerId === M.id && s.mode === 'stop'), 'spirit stop');
  await delay(600);
  const stop1 = [...M.messages].reverse().find(m => m.type === 'spirits')?.spirits.find(s => s.ownerId === M.id);
  M.move(-44, 0);
  await delay(1200);
  const stop2 = [...M.messages].reverse().find(m => m.type === 'spirits')?.spirits.find(s => s.ownerId === M.id);
  assert(stop1 && stop2 && Math.hypot(stop2.x - stop1.x, stop2.z - stop1.z) < 1.2, 'stop spirit stays put while owner moves away');
  console.log('OK 道士通灵：跟随贴主人、停止原地不动');

  // ---- 道士：催眠 5 秒（概率）+ 被打醒 ----
  let asleep = false;
  for (let round = 0; round < 3 && !asleep; round++) {
    for (const [caster, cx] of [[M, -44], [M2, -42], [M3, -40]]) {
      caster.send({ type: 'skill', skillId: 'hypnosis', angle: Math.atan2(-42 - cx, 15 - 8) });
      await delay(200);
    }
    await delay(800);
    asleep = [M, M2, M3].some(c => c.messages.some(m => m.type === 'classSkill' && m.id === 'hypnosis' && m.asleep));
    if (!asleep) await delay(10200);
  }
  assert(asleep, 'hypnosis eventually lands (70% x up to 9 tries)');
  const vHit = V.messages.find(m => m.type === 'hit' && m.weaponId === 'hypnosis');
  assert(vHit && Number.isFinite(vHit.sleepUntil), 'victim got sleepUntil');
  // 睡眠中移动无效
  V.send({ type: 'move', x: -42, y: 0, z: 22, rot: 0, moving: false });
  await delay(400);
  const snapStill = [...M.messages].reverse().find(m => m.type === 'snapshot')?.players.find(p => p.id === V.id);
  assert(snapStill && Math.abs(snapStill.z - 15) < 1, 'sleeping V cannot move, z=' + (snapStill && snapStill.z));
  // 打醒：M2 普通攻击命中已入睡的 V
  const wakeCast = 'wake-' + randomUUID();
  M2.send({ type: 'cast', castId: wakeCast, weaponId: 'cards', x: -42, y: 2, z: 8, dx: 0, dy: 0.04, dz: 1 });
  await delay(220);
  M2.send({ type: 'hitClaim', targetId: V.id, castId: wakeCast });
  await delay(400);
  V.send({ type: 'move', x: -42, y: 0, z: 20, rot: 0, moving: false });
  await delay(800);
  const snapMoved = [...M.messages].reverse().find(m => m.type === 'snapshot')?.players.find(p => p.id === V.id);
  assert(snapMoved && snapMoved.z > 17, 'woken V can move again, z=' + (snapMoved && snapMoved.z));
  console.log('OK 道士催眠：入睡 5 秒不能动，被打一下即醒');

  for (const x of [W, F1, F2, F3, P1, FT, S, T1, T2, T3, T4, M, M2, M3, V]) x.close();
  console.log('CLASS_SKILLS_OK');
})().catch(err => { console.error(err); process.exit(1); });
