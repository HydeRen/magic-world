/*
 * 账号系统测试：绑定用户名密码（任意长度）、用户名占用拒绝、密码登录换设备找回。
 * 仅对临时测试服运行：
 *   MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/account.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const HTTP = URL.replace(/^ws/, 'http').replace(/\/ws$/, '');
const RUN = randomUUID().slice(0, 6);
const USERNAME = '玩家' + RUN;

async function post(path, body) {
  const res = await fetch(HTTP + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function join(token, extra = {}) {
  const ws = new WebSocket(URL);
  const messages = [];
  ws.on('message', raw => messages.push(JSON.parse(raw)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const send = obj => ws.send(JSON.stringify(obj));
  send({ type: 'hello', token, ...extra });
  const started = Date.now();
  let session = null;
  while (Date.now() - started < 15000 && !session) {
    session = messages.find(m => m.type === 'session');
    if (!session) await delay(25);
  }
  assert(session, 'session received');
  if (session.status === 'need_create') {
    send({ type: 'createCharacter', name: '账号测试君' + RUN, classId: 'card' });
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) {
      session = [...messages].reverse().find(m => m.type === 'session' && m.status === 'alive');
      if (session) break;
      await delay(25);
    }
  }
  return { ws, messages, session, id: session.identityId };
}

(async () => {
  const deviceToken = 'acct-device-' + randomUUID();
  const first = await join(deviceToken);
  assert.equal(first.session.accountBound, false, 'fresh identity not bound');
  const identityId = first.id;
  first.ws.close();
  await delay(300);

  // 任意长度密码都行：这里用 1 位密码
  const bind = await post('/api/account/bind', { deviceToken, username: USERNAME, password: 'x' });
  assert.equal(bind.status, 200, 'bind ok: ' + JSON.stringify(bind.body));
  assert(bind.body.token, 'bind returns session token');
  console.log('OK 任意长度密码绑定成功');

  const taken = await post('/api/account/bind', { deviceToken: 'acct-other-' + randomUUID(), username: USERNAME, password: 'whatever' });
  // 另一设备令牌没有身份会先被拒绝；用已登录身份的令牌测占用：
  const device2 = 'acct-device2-' + randomUUID();
  const second = await join(device2);
  const secondToken = device2;
  second.ws.close();
  await delay(200);
  const taken2 = await post('/api/account/bind', { deviceToken: secondToken, username: USERNAME.toUpperCase(), password: 'y' });
  assert.equal(taken2.status, 409, 'username taken (case-insensitive) rejected: ' + JSON.stringify(taken2.body));
  console.log('OK 用户名占用被拒绝（大小写不敏感）');

  const wrong = await post('/api/account/login', { username: USERNAME, password: 'wrong' });
  assert.equal(wrong.status, 401, 'wrong password 401');
  console.log('OK 密码错误被拒绝');

  const login = await post('/api/account/login', { username: USERNAME, password: 'x' });
  assert.equal(login.status, 200, 'login ok: ' + JSON.stringify(login.body));
  const third = await join('acct-newdevice-' + randomUUID(), { accountToken: login.body.token });
  assert.equal(third.id, identityId, 'account login restores same identity');
  assert.equal(third.session.accountBound, true, 'session reports bound');
  assert.equal(third.session.accountUsername, USERNAME, 'session reports username');
  third.ws.close();
  console.log('OK 换设备凭账号登录找回同一角色');
  console.log('ACCOUNT_OK');
})().catch(err => { console.error(err); process.exit(1); });
