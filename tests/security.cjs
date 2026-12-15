/*
 * 安全加固测试：账号失败锁定、令牌 30 天过期、退出登录、游客祭坛每日上限、反派游荡范围。
 * 需要先启动临时测试服（建议带 ORACLE_ANON_DAILY=2），并通过 SEC_TEST_DB 指定数据库：
 *   SEC_TEST_DB=/tmp/opencode/sec-test.db MAGIC_WS_URL=ws://127.0.0.1:8198/ws node tests/security.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const HTTP = URL.replace(/^ws/, 'http').replace(/\/ws$/, '');
const DB_PATH = process.env.SEC_TEST_DB || '';
assert(DB_PATH.includes('sec'), 'refusing non-test DB: ' + DB_PATH);
const RUN = randomUUID().slice(0, 6);

async function post(path, body) {
  const res = await fetch(HTTP + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function join(token, name, extra = {}) {
  const ws = new WebSocket(URL);
  const messages = [];
  ws.on('message', raw => messages.push(JSON.parse(raw)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const send = obj => ws.send(JSON.stringify(obj));
  send({ type: 'hello', token, ...extra });
  const started = Date.now();
  let session = null;
  while (Date.now() < started + 15000 && !session) {
    session = messages.find(m => m.type === 'session');
    if (!session) await delay(25);
  }
  assert(session, 'session received');
  if (session.status === 'need_create') {
    send({ type: 'createCharacter', name, classId: 'card' });
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) {
      session = [...messages].reverse().find(m => m.type === 'session' && m.status === 'alive');
      if (session) break;
      await delay(25);
    }
  }
  return { ws, messages, session };
}

(async () => {
  // ---- 1) 按账号失败锁定 ----
  const devA = 'sec-a-' + randomUUID();
  const a = await join(devA, '锁测君' + RUN);
  a.ws.close(); await delay(300);
  const userA = 'lock' + RUN;
  const bindA = await post('/api/account/bind', { deviceToken: devA, username: userA, password: 'pw123' });
  assert.equal(bindA.status, 200, 'bind A: ' + JSON.stringify(bindA.body));
  for (let i = 0; i < 5; i++) {
    const r = await post('/api/account/login', { username: userA, password: 'wrong' });
    assert.equal(r.status, 401, 'wrong attempt ' + (i + 1) + ' -> 401, got ' + r.status);
  }
  const locked = await post('/api/account/login', { username: userA, password: 'pw123' });
  assert.equal(locked.status, 429, 'correct password while locked -> 429, got ' + locked.status + ' ' + JSON.stringify(locked.body));
  console.log('OK 五次失败后账号锁定（正确密码也被拒）');

  // ---- 2) 令牌过期 + 退出登录 ----
  const devB = 'sec-b-' + randomUUID();
  const bch = await join(devB, '过期君' + RUN);
  const idB = bch.session.identityId;
  bch.ws.close(); await delay(300);
  const userB = 'exp' + RUN;
  const bindB = await post('/api/account/bind', { deviceToken: devB, username: userB, password: 'pw123' });
  assert.equal(bindB.status, 200, 'bind B');
  const tokB = bindB.body.token;
  const okLogin = await post('/api/account/login', { username: userB, password: 'pw123' });
  assert.equal(okLogin.status, 200, 'login B ok');
  const tokB2 = okLogin.body.token;
  const db = new Database(DB_PATH);
  db.prepare('UPDATE accounts SET last_login_at=? WHERE identity_id=?').run(Date.now() - 31 * 86400000, idB);
  db.close();
  const expired = await join('sec-fresh-' + randomUUID(), '临时君', { accountToken: tokB2 });
  assert.notEqual(expired.session.identityId, idB, 'expired token does not restore B, got ' + expired.session.identityId);
  assert.equal(expired.session.accountBound, false, 'expired session reports unbound');
  expired.ws.close();
  console.log('OK 超过 30 天未登录的令牌已失效');

  const relogin = await post('/api/account/login', { username: userB, password: 'pw123' });
  assert.equal(relogin.status, 200, 'relogin B ok: ' + JSON.stringify(relogin.body));
  const tokB3 = relogin.body.token;
  const restored = await join('sec-fresh2-' + randomUUID(), '临时君', { accountToken: tokB3 });
  assert.equal(restored.session.identityId, idB, 'fresh token restores same identity');
  restored.ws.close(); await delay(300);
  const lo = await post('/api/account/logout', { accountToken: tokB3 });
  assert.equal(lo.status, 200, 'logout ok');
  const afterLo = await join('sec-fresh3-' + randomUUID(), '临时君', { accountToken: tokB3 });
  assert.notEqual(afterLo.session.identityId, idB, 'logged-out token does not restore B');
  afterLo.ws.close();
  console.log('OK 退出登录后令牌失效');

  // ---- 3) 游客祭坛每日上限（测试服需以 ORACLE_ANON_DAILY=2 启动） ----
  const devOra = 'sec-oracle-' + randomUUID();
  const ora = await join(devOra, '祭坛君' + RUN);
  ora.ws.close(); await delay(300);
  let capped = false;
  for (let i = 0; i < 6 && !capped; i++) {
    const res = await fetch(HTTP + '/api/oracle/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: devOra, deity: 'merlin', text: '你好，今日来请教。' }),
    });
    const body = await res.json().catch(() => ({}));
    console.log('oracle try', i + 1, res.status, body.error || 'ok');
    if (res.status === 429 && String(body.error || '').includes('游客')) capped = true;
    await delay(4200);
  }
  assert(capped, 'anonymous oracle daily cap reached');
  console.log('OK 游客祭坛每日上限生效');

  // ---- 4) 反派游荡范围抽样 ----
  const obs = await join('sec-obs-' + randomUUID(), '观察君' + RUN);
  const segs = new Map(); // id -> {points:[{x,z}], last}
  let inCamp = 0, samples = 0;
  const tEnd = Date.now() + 25000;
  while (Date.now() < tEnd) {
    const list = [...obs.messages].reverse().find(m => m.type === 'npcList')?.items || [];
    for (const n of list) {
      if (!n.hostile || n.rank === 'boss') continue;
      samples++;
      if (Math.hypot(n.x - 44, n.z + 34) < 15) inCamp++;
      let seg = segs.get(n.id);
      if (!seg || Math.hypot(n.x - seg.last.x, n.z - seg.last.z) > 4) { seg = { first: { x: n.x, z: n.z }, last: { x: n.x, z: n.z }, span: 0 }; segs.set(n.id, seg); }
      seg.span = Math.max(seg.span, Math.hypot(n.x - seg.first.x, n.z - seg.first.z));
      seg.last = { x: n.x, z: n.z };
    }
    await delay(600);
  }
  assert(samples > 100, 'enough npc samples: ' + samples);
  assert.equal(inCamp, 0, 'raiders never wandered into camp zone, samples in camp=' + inCamp);
  for (const [id, seg] of segs) assert(seg.span <= 34, `raider ${id} span ${seg.span.toFixed(1)} <= 34`);
  console.log(`OK 反派游荡范围抽样通过（样本 ${samples}，未进入营地）`);
  obs.ws.close();
  console.log('SECURITY_OK');
})().catch(err => { console.error(err); process.exit(1); });
