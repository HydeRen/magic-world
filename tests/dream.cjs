/*
 * 造梦工厂测试：啊Force教学定价 10000 金币。
 * 金币不足拒绝购买；getDream 返回价格与未购买状态。
 * 仅对临时测试服运行：
 *   MAGIC_WS_URL=ws://127.0.0.1:8180/ws node tests/dream.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const messages = [];
const ws = new WebSocket(URL);
ws.on('message', raw => messages.push(JSON.parse(raw)));
const send = obj => ws.send(JSON.stringify(obj));
async function waitFor(pred, label, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const hit = [...messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
    if (hit) return hit;
    await delay(25);
  }
  throw new Error('timeout: ' + label);
}
const goldNow = () => messages.filter(m => m.type === 'combat').at(-1)?.character?.gold ?? 50;

(async () => {
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  send({ type: 'hello', token: 'dream-' + randomUUID() });
  let session = (await waitFor(m => m.type === 'session', 'session')).status;
  if (session === 'need_create') send({ type: 'createCharacter', name: '学徒' + randomUUID().slice(0, 4), classId: 'card' });
  await waitFor(m => m.type === 'session' && m.status === 'alive', 'alive');
  await delay(2400);

  send({ type: 'getDream' });
  const state = await waitFor(m => m.type === 'dreamState', 'dream state');
  assert.equal(state.price, 10000, 'dream price is 10000, got ' + state.price);
  assert.equal(state.owned, false, 'not owned initially');
  console.log('OK 啊Force教学定价 10000 金币');

  send({ type: 'move', x: 13.5, y: 0, z: 62, rot: 0, moving: false });
  await delay(250);
  const before = goldNow();
  send({ type: 'buyDream' });
  await waitFor(m => m.type === 'notice' && m.text.includes('金币不够'), 'insufficient notice');
  assert.equal(goldNow(), before, 'insufficient funds did not deduct');
  console.log('OK 金币不足拒绝购买，余额不变 ' + before);
  console.log('DREAM_PRICE_OK');
  ws.close();
})().catch(err => { console.error(err); process.exit(1); });
