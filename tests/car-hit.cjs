/*
 * 开车撞击测试：服务端按车速结算撞击伤害。
 * 验证：白色宝马 320 在车队快照中；低速不伤人；高速撞击玩家掉血且 weaponId=car。
 * node tests/car-hit.cjs 自动启动 8001 临时测试服。
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const {run,start,base}=require('./local-world.cjs');
const URL = 'ws://'+base+'/ws';

async function join(name) {
  const ws = new WebSocket(URL);
  const messages = [];
  ws.on('message', raw => messages.push(JSON.parse(raw)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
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
  send({ type: 'hello', token: randomUUID() });
  let session = await waitFor(m => m.type === 'session', 'session');
  if (session.status === 'need_create') {
    send({ type: 'createCharacter', name, classId: 'card' });
    session = await waitFor(m => m.type === 'session' && m.status === 'alive', 'created');
  }
  return { ws, send, messages, waitFor, id: session.identityId, hp: session.character.hp,
    protectionMs: Math.max(0, session.character.shieldUntil-session.serverTime) };
}

run(async () => {
  await start();
  const driver = await join('司机' + randomUUID().slice(0, 4));
  const victim = await join('路人' + randomUUID().slice(0, 4));
  try {
    const snap = await driver.waitFor(m => m.type === 'snapshot' && m.cars, 'cars snapshot');
    const ids = snap.cars.map(c => c.id);
    assert(ids.includes('audi-tt') && ids.includes('bmw320') && ids.includes('wagon'), 'fleet has audi/bmw/wagon: ' + ids);
    assert(snap.cars.find(c => c.id === 'bmw320').name.includes('宝马 320'), 'bmw320 named');
    assert(snap.car.id === 'audi-tt', 'legacy snapshot.car is audi');
    console.log('OK 车队快照包含白色宝马 320');

    await delay(victim.protectionMs + 150); // 跟随服务端出生保护时长
    victim.send({ type: 'move', x: 47, y: 0, z: -52, rot: 0, moving: false });
    driver.send({ type: 'move', x: 47, y: 0, z: -63, rot: 0, moving: false });
    await delay(300);
    driver.send({type:'squad',op:'mode',mode:'all'});
    driver.send({ type: 'ride', carId: 'bmw320' });
    await driver.waitFor(m => m.type === 'car' && m.cars?.find(c => c.id === 'bmw320')?.driver === driver.id, 'bmw driven');

    // 低速蹭碰：1 米/数百毫秒，服务端速度远低于 5 m/s，不应掉血。
    driver.send({ type: 'move', x: 47, y: 0, z: -62, rot: 0, moving: true, driving: true });
    await delay(700);
    const lowHit = victim.messages.some(m => m.type === 'hit');
    assert(!lowHit, 'low-speed bump deals no damage');
    console.log('OK 低速蹭碰不掉血');

    // 高速南下：每 110ms 前进约 1.9 米（约 17 m/s），撞向被害者。
    for (let i = 0; i < 10; i++) {
      driver.send({ type: 'move', x: 47, y: 0, z: -60 + i * 1.9, rot: 0, moving: true, driving: true });
      await delay(110);
    }
    const hit = await victim.waitFor(m => m.type === 'hit' && m.weaponId === 'car', 'car hit', 8000);
    assert(hit.hp < victim.hp, 'car hit reduced hp to ' + hit.hp);
    assert(hit.dmg >= 8, 'car hit dmg sane: ' + hit.dmg);
    console.log('OK 高速撞击掉血 dmg=' + hit.dmg + ' hp=' + hit.hp);

    driver.send({ type: 'ride' });
    console.log('CAR_HIT_OK');
  } finally {
    driver.ws.close();
    victim.ws.close();
  }
});
