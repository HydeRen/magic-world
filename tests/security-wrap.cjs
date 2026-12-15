/*
 * 安全收尾回归：教学视频票据鉴权、退出登录立刻断线、原型键输入、静态媒体路由、安全响应头、WS Origin。
 * 仅对临时测试服运行：
 *   SECWRAP_DB=/tmp/opencode/secwrap.db MAGIC_WS_URL=ws://127.0.0.1:8219/ws node tests/security-wrap.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const HTTP = URL.replace(/^ws/, 'http').replace(/\/ws$/, '');
const DB_PATH = process.env.SECWRAP_DB || '';
assert(DB_PATH.includes('secwrap'), 'refusing non-test DB: ' + DB_PATH);
const RUN = randomUUID().slice(0, 6);

async function post(path, body) {
  const res = await fetch(HTTP + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function join(token, name, extra = {}, wsOpts = {}) {
  const ws = new WebSocket(URL, wsOpts);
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
  return { ws, messages, session, send, id: session.identityId };
}
const latestCombat = c => [...c.messages].reverse().find(m => m.type === 'combat')?.character;

(async () => {
  // ---- 1) 安全响应头 + 匿名视频/媒体路由拒绝 ----
  const home = await fetch(HTTP + '/');
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.equal(home.headers.get('referrer-policy'), 'no-referrer');
  assert(home.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"), 'CSP present');
  const anon = await fetch(HTTP + '/dream-video.mp4', { headers: { Range: 'bytes=0-1023' } });
  assert.equal(anon.status, 403, 'anonymous video must be 403');
  const badTicket = await fetch(HTTP + '/dream-video.mp4?ticket=abc.def', { headers: { Range: 'bytes=0-1023' } });
  assert.equal(badTicket.status, 403, 'forged ticket must be 403');
  const media = await fetch(HTTP + '/media/tiger-video-a.mp4');
  assert.equal(media.status, 404, 'generic /media mp4 route removed');
  console.log('OK 匿名/伪造票据拿不到教学视频，/media 直链已关闭，安全响应头生效');

  // ---- 2) 购买前不发许可，购买后票据可播放，老买家也可播放 ----
  const dev = 'secwrap-buy-' + randomUUID();
  const buyer = await join(dev, '视频买家' + RUN);
  const noTicket = await post('/api/dream/ticket', { token: dev });
  assert.equal(noTicket.status, 403, 'unpurchased ticket rejected: ' + JSON.stringify(noTicket.body));
  // 先断开让服务器存好角色，再给测试角色足够金币，重新上线走到造梦工厂摊位前购买
  buyer.ws.close(); await delay(350);
  const db = new Database(DB_PATH);
  db.prepare('UPDATE characters SET gold=10050 WHERE identity_id=?').run(buyer.id);
  const buyer2 = await join(dev, '视频买家' + RUN);
  buyer2.send({ type: 'move', x: 13.5, y: 0, z: 62, rot: 0, moving: false });
  await delay(250);
  buyer2.send({ type: 'buyDream' });
  await delay(500);
  const ticketRes = await post('/api/dream/ticket', { token: dev });
  assert.equal(ticketRes.status, 200, 'purchased ticket ok: ' + JSON.stringify(ticketRes.body));
  assert(ticketRes.body.ticket, 'ticket returned');
  const video = await fetch(HTTP + '/dream-video.mp4?ticket=' + encodeURIComponent(ticketRes.body.ticket), { headers: { Range: 'bytes=0-1023' } });
  assert.equal(video.status, 206, 'valid ticket streams video with range');
  assert.equal((await video.arrayBuffer()).byteLength, 1024);
  // 老买家：直接有 dream_lessons 记录、未在线购买过
  const oldDev = 'secwrap-old-' + randomUUID();
  const oldBuyer = await join(oldDev, '老买家' + RUN);
  db.prepare('INSERT OR IGNORE INTO dream_lessons VALUES(?,?)').run(oldBuyer.id, Date.now() - 86400000);
  const oldTicket = await post('/api/dream/ticket', { token: oldDev });
  assert.equal(oldTicket.status, 200, 'old buyer ticket ok');
  const oldVideo = await fetch(HTTP + '/dream-video.mp4?ticket=' + encodeURIComponent(oldTicket.body.ticket), { headers: { Range: 'bytes=0-1023' } });
  assert.equal(oldVideo.status, 206, 'old buyer can stream');
  console.log('OK 未购买拿不到许可；购买后与老买家凭短时票据都能正常 206 播放');

  // ---- 3) 原型键不能把金币变 NaN 或塞进非法物品 ----
  const devP = 'secwrap-proto-' + randomUUID();
  const proto = await join(devP, '原型键' + RUN);
  proto.send({ type: 'move', x: 0, y: 0, z: 64, rot: 0, moving: false });
  await delay(250);
  for (const act of ['constructor', '__proto__', 'toString']) proto.send({ type: 'buy', act });
  for (const weaponId of ['constructor', '__proto__']) proto.send({ type: 'equip', weaponId });
  await delay(400);
  let row = db.prepare('SELECT gold,weapon,owned_json FROM characters WHERE identity_id=?').get(proto.id);
  assert.equal(row.gold, 50, 'gold unchanged after prototype buy attempts, got ' + row.gold);
  assert.equal(row.weapon, 'cards');
  assert.equal(row.owned_json, '["cards"]');
  proto.send({ type: 'move', x: -15, y: 0, z: 64, rot: 0, moving: false });
  await delay(250);
  for (const itemId of ['constructor', '__proto__']) proto.send({ type: 'buyGear', itemId });
  proto.send({ type: 'equipGear', slot: 'constructor', itemId: 'constructor' });
  await delay(400);
  row = db.prepare('SELECT gold,weapon,owned_json FROM characters WHERE identity_id=?').get(proto.id);
  assert.equal(row.gold, 50, 'gold unchanged after prototype gear attempts');
  assert.equal(row.weapon, 'cards');
  console.log('OK 原型键输入被拒绝，金币/武器存档未被破坏');

  // ---- 4) 退出登录立刻断开现有 WebSocket，旧令牌失效，设备仍可当游客回来 ----
  const devL = 'secwrap-logout-' + randomUUID();
  const ch = await join(devL, '退登君' + RUN);
  const idL = ch.id;
  ch.ws.close(); await delay(250);
  const bind = await post('/api/account/bind', { deviceToken: devL, username: 'lo' + RUN, password: 'pw' });
  assert.equal(bind.status, 200, 'bind ok');
  const accountToken = bind.body.token;
  const live = await join('secwrap-newdevice-' + randomUUID(), '退登君' + RUN, { accountToken });
  assert.equal(live.id, idL, 'account token restores identity');
  let closedCode = null;
  live.ws.on('close', code => { closedCode = code; });
  const lo = await post('/api/account/logout', { accountToken });
  assert.equal(lo.status, 200);
  const t0 = Date.now();
  while (Date.now() - t0 < 3000 && closedCode === null) await delay(25);
  assert(closedCode !== null, 'existing WS must be closed on logout');
  assert.equal(closedCode, 4002, 'logout close code, got ' + closedCode);
  const loggedOut = live.messages.find(m => m.type === 'loggedOut');
  assert(loggedOut, 'loggedOut notice delivered');
  const after = await join('secwrap-newdevice2-' + randomUUID(), '临时' + RUN, { accountToken });
  assert.notEqual(after.id, idL, 'old account token invalid after logout');
  after.ws.close();
  const guest = await join(devL, '退登君' + RUN);
  assert.equal(guest.id, idL, 'device token still restores character as guest');
  assert.equal(guest.session.accountBound, false, 'account unbound after logout');
  console.log('OK 退出登录立刻断开在线 WebSocket（4002），旧令牌失效，设备令牌仍可游客登录');

  // ---- 5) 跨站 WebSocket Origin 被拒 ----
  const evil = new WebSocket(URL, { origin: 'https://evil.example' });
  let evilClosed = null;
  evil.on('close', code => { evilClosed = code; });
  await new Promise((res, rej) => { evil.once('open', res); evil.once('error', rej); });
  const t1 = Date.now();
  while (Date.now() - t1 < 3000 && evilClosed === null) await delay(25);
  assert.equal(evilClosed, 1008, 'cross-origin WS rejected');
  console.log('OK 跨站 Origin 的 WebSocket 连接被拒绝');

  // ---- 6) 单连接不能无限创建新身份 ----
  const spam = new WebSocket(URL);
  const spamMsgs = [];
  spam.on('message', raw => spamMsgs.push(JSON.parse(raw)));
  await new Promise((res, rej) => { spam.once('open', res); spam.once('error', rej); });
  for (let i = 0; i < 4; i++) {
    spam.send(JSON.stringify({ type: 'hello', token: 'secwrap-spam-' + randomUUID() }));
    await delay(120);
  }
  assert(spamMsgs.some(m => m.type === 'error' && m.code === 'auth'), 'new identity spam limited');
  spam.close();
  console.log('OK 单连接新建身份数量受限');

  db.close();
  buyer2.ws.close(); oldBuyer.ws.close(); proto.ws.close(); guest.ws.close();
  console.log('SECURITY_WRAP_OK');
})().catch(err => { console.error(err); process.exit(1); });
