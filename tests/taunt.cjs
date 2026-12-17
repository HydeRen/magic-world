/*
 * 特殊技能「嘲讽」测试：15 米内男性玩家定身 5 秒并扣 20% 最大生命；女性/超范围不受影响；CD 5 秒；可聊天不可移动；击杀算击杀。
 * 仅对临时测试服运行：
 *   TAUNT_DB=/tmp/opencode/taunt.db MAGIC_WS_URL=ws://127.0.0.1:8226/ws node tests/taunt.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.TAUNT_DB || '';
assert(DB_PATH.includes('taunt'), 'refusing non-test DB: ' + DB_PATH);
const RUN = randomUUID().slice(0, 6);

async function join(token, name, gender) {
  const ws = new WebSocket(URL);
  const messages = [];
  ws.on('message', raw => messages.push(JSON.parse(raw)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const send = obj => ws.send(JSON.stringify(obj));
  send({ type: 'hello', token });
  const started = Date.now();
  let session = null;
  while (Date.now() < started + 15000 && !session) {
    session = messages.find(m => m.type === 'session');
    if (!session) await delay(25);
  }
  assert(session, 'session');
  if (session.status === 'need_create') {
    send({ type: 'createCharacter', name, classId: 'card', gender });
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) {
      session = [...messages].reverse().find(m => m.type === 'session' && m.status === 'alive');
      if (session) break;
      await delay(25);
    }
  }
  return { ws, messages, session, send, id: session.identityId, token };
}
async function waitFor(c, pred, label, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const hit = [...c.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
    if (hit) return hit;
    await delay(25);
  }
  throw new Error('timeout: ' + label);
}
const latestCombat = c => [...c.messages].reverse().find(m => m.type === 'combat')?.character;
const count = (c, pred) => c.messages.filter(m => { try { return pred(m); } catch { return false; } }).length;

(async () => {
  const db = new Database(DB_PATH);
  // 建立角色
  const a = await join('taunt-a-' + randomUUID(), '小兔测试' + RUN, 'female');
  const b = await join('taunt-b-' + randomUUID(), '男目标' + RUN, 'male');
  const c = await join('taunt-c-' + randomUUID(), '女路人' + RUN, 'female');
  const d = await join('taunt-d-' + randomUUID(), '远处男' + RUN, 'male');
  const e = await join('taunt-e-' + randomUUID(), '残血男' + RUN, 'male');
  for (const x of [a, b, c, d, e]) { x.ws.close(); }
  await delay(500);
  // 只给 A 配嘲讽；E 残血用来验证击杀
  db.exec('UPDATE characters SET shield_until=0');
  db.prepare("UPDATE characters SET special_skill='taunt', gender='female' WHERE identity_id=?").run(a.id);
  db.prepare('UPDATE characters SET hp=10, max_hp=100, gender=? WHERE identity_id=?').run('male', e.id);
  // 用原设备令牌重新上线
  const reopen = async (old) => {
    const ws = new WebSocket(URL);
    const messages = [];
    ws.on('message', raw => messages.push(JSON.parse(raw)));
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    const send = obj => ws.send(JSON.stringify(obj));
    send({ type: 'hello', token: old.token });
    const started = Date.now();
    let session = null;
    while (Date.now() - started < 15000 && !session) {
      session = messages.find(m => m.type === 'session');
      if (!session) await delay(25);
    }
    return { ws, messages, session, send, id: old.id, token: old.token };
  };
  const A = await reopen(a), B = await reopen(b), C = await reopen(c), D = await reopen(d), E = await reopen(e);
  for (const x of [A, B, C, D, E]) {
    assert.equal(x.session.character.gender, x === C || x === A ? 'female' : 'male', 'gender synced');
  }
  assert((A.session.character.mySpecials || []).includes('taunt'), 'taunt bound to A, got ' + JSON.stringify(A.session.character.mySpecials));
  assert.equal(A.session.character.magicBunny,true);
  for(const other of [B,C,D,E])assert.equal(other.session.character.magicBunny,false);
  // 在空地测试，保持原有相对距离，D 距 A 17 米。
  A.send({ type: 'move', x: 85, y: 0, z: 45, rot: 0, moving: false });
  B.send({ type: 'move', x: 90, y: 0, z: 45, rot: 0, moving: false });
  C.send({ type: 'move', x: 87, y: 0, z: 45, rot: 0, moving: false });
  E.send({ type: 'move', x: 88, y: 0, z: 45, rot: 0, moving: false });
  D.send({ type: 'move', x: 102, y: 0, z: 45, rot: 0, moving: false });
  await delay(2400);
  await waitFor(B, m=>m.type==='snapshot' && m.players.some(p=>p.id===A.id&&p.magicBunny), 'witch visible to other players');
  for (const x of [A, B, C, D, E]) x.messages.length = 0;

  // 第一次嘲讽
  A.send({type:'squad',op:'mode',mode:'all'});
  A.send({ type: 'special', skillId: 'taunt' });
  const shout = await waitFor(A, m => m.type === 'specialSkill' && m.from === A.id, 'shout');
  assert.equal(shout.text, '没人管你叫老公');
  assert.equal(shout.radius, 15);
  const hitB = await waitFor(B, m => m.type === 'hit' && m.weaponId === 'taunt', 'B hit');
  assert.equal(hitB.dmg, 20, '20% of max 100 hp');
  assert(Number.isFinite(hitB.stunnedUntil), 'stun deadline sent');
  // E 只有 10 血：20% 最大生命 = 20 点，直接打死（按最大生命算，不是当前生命的 20%）
  const death = await waitFor(A, m => m.type === 'death' && m.victimId === E.id, 'E killed by taunt');
  assert.equal(death.killerId, A.id, 'taunt kill credited to A');
  await waitFor(A, m => m.type === 'combat' && m.character.kills >= 1, 'killer kill count');
  const ac = latestCombat(A);
  assert.equal(ac.kills, 1, 'A kills +1');
  assert.equal(ac.gold, 150, 'A gets kill reward gold');
  await delay(250);
  assert.equal(latestCombat(B).hp, 80, 'B hp 80');
  assert.equal(count(C, m => m.type === 'hit' && m.weaponId === 'taunt'), 0, 'female C not hit');
  assert.equal(count(D, m => m.type === 'hit' && m.weaponId === 'taunt'), 0, 'out-of-range D not hit');
  console.log('OK 嘲讽大喊「没人管你叫老公」；15 米内男性扣 20% 最大生命，女性/超范围不中；击杀算 A 的');

  // 被定住时不能移动，但能聊天
  B.send({ type: 'move', x: 55, y: 0, z: 45, rot: 0, moving: false });
  B.send({ type: 'chat', text: '我被定住了' });
  await waitFor(A, m => m.type === 'chat' && m.from === B.id && m.text === '我被定住了', 'stunned can chat');
  await delay(350);
  let snapB = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 2000 && !snapB) {
    const snap = [...A.messages].reverse().find(m => m.type === 'snapshot');
    snapB = snap?.players.find(p => p.id === B.id);
    if (!snapB) await delay(50);
  }
  assert(snapB, 'snapshot sees B');
  assert(Math.abs(snapB.x - 90) < 0.2, 'stunned B did not move, x=' + snapB.x);
  console.log('OK 定身 5 秒内移动被服务器拒绝，但聊天正常');

  // CD 5 秒：立刻再按无效；5 秒后可以再放
  const shoutsBefore = count(A, m => m.type === 'specialSkill');
  A.send({ type: 'special', skillId: 'taunt' });
  await delay(350);
  assert.equal(count(A, m => m.type === 'specialSkill'), shoutsBefore, 'CD blocks immediate recast');
  await delay(5000);
  A.send({ type: 'special', skillId: 'taunt' });
  await waitFor(A, m => m.type === 'specialSkill' && m.from === A.id && count(A, x => x.type === 'specialSkill') >= shoutsBefore + 1, 'second shout');
  await waitFor(B, m => m.type === 'hit' && m.weaponId === 'taunt' && m.hp === 60, 'B second hit');
  const hitsB = count(B, m => m.type === 'hit' && m.weaponId === 'taunt');
  assert.equal(hitsB, 2, 'second taunt hits B again after 5s CD');
  await waitFor(B, m => m.type === 'combat' && m.character.hp === 60, 'B combat 60');
  assert.equal(latestCombat(B).hp, 60, 'B hp 60 after second taunt');
  console.log('OK 冷却 5 秒；第二次嘲讽命中 B，血量 80 -> 60');

  db.close();
  for (const x of [A, B, C, D, E]) x.ws.close();
  console.log('TAUNT_OK');
})().catch(err => { console.error(err); process.exit(1); });
