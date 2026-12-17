const { run, start, stop, db, join } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
const wait = require('node:timers/promises').setTimeout;
run(async () => {
  await start();
  let a = await join('card', 'alice-test'),
    b = await join('mentalist', 'bob-test');
  const op = (p, op, m = {}) => p.send({ type: 'veil', op, ...m });
  a.move(-168, -111);
  op(a, 'travel');
  await a.take('veilNote', (m) => m.text.includes('10'));
  await stop();
  const d = new DB(db);
  d.prepare('update characters set level=10,x=-168,z=-111,gold=200000,gear_json=?').run(
    JSON.stringify({ owned: ['hat-heart'], glory: { stamps: 150, plus: 5 } })
  );
  await start();
  a = await join('card', 'alice-test');
  b = await join('mentalist', 'bob-test');
  for (const p of [a, b]) {
    op(p, 'travel');
    await p.take('veilTravel', (m) => m.enter);
    op(p, 'get');
    const data = await p.take('veilPack');
    assert.equal(data.stamps, 155);
    assert.equal(data.b.scroll, 3);
  }
  op(a, 'drop', { gold: 333 });
  let g = (await a.take('veilNear', (m) => m.drops.length)).drops[0];
  op(b, 'take', { id: g.id });
  await b.take('veilNote', (m) => m.text.includes('保护'));
  op(a, 'take', { id: g.id });
  await a.take('veilPack', (m) => m.gold === 200000);
  op(a, 'invite', { to: b.id });
  let t = await b.take('veilDeal');
  const act = async (p, action, params = {}) => {
    op(p, action, { id: t.id, rev: t.rev, ...params });
    t = await p.take('veilDeal', (m) => m.ended || m.rev > t.rev);
  };
  await act(b, 'accept');
  await act(a, 'offer', { gold: 200, qty: { scroll: 2 } });
  await act(b, 'lock');
  await act(a, 'lock');
  await act(b, 'offer', { gold: 5 });
  assert(!t.locked.some(Boolean));
  await act(b, 'lock');
  await act(a, 'lock');
  await act(b, 'confirm');
  await act(a, 'confirm');
  assert.equal(t.text, '交易完成');
  await b.take('veilPack', (m) => m.gold === 200195 && m.b.scroll === 5);
  await stop();
  d.prepare('UPDATE characters SET x=-11,z=-8').run();
  await start();
  a = await join('card', 'alice-test');
  assert.equal(a.character.room, 'veil');
  op(a, 'upgrade', { id: 'fan', old: -1, path: 1, lv: 0 });
  await a.take('veilPack', (m) => m.b.skills.fan?.lv === 1);
  op(a, 'travel');
  await a.take('veilTravel', (m) => !m.enter);
  await stop();
  assert.equal(d.prepare('select count(*) c from veil_exchange').get().c, 1);
  d.close();
  console.log('PASS gate, persistence, loot, exchange, skills, island return');
});
