'use strict';
const { run, start, stop, db, join } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
run(async () => {
  await start();
  const key = 'market-veil',
    key2 = 'market-other';
  let a = await join('stage', key),
    b = await join('card', key2);
  await stop();
  const d = new DB(db),
    op = (p, op, m = {}) => p.send({ type: 'veil', op, ...m });
  const prep = d.prepare("update characters set room='veil',hall=1,level=10,x=?,z=?,gold=500000,gear_json=?");
  prep.run(-8, 0, JSON.stringify({ glory: { plus: 4, stamps: 400 }, owned: ['wand-nova'], wandId: 'wand-nova' }));
  const move = async (x, z) => {
    await stop();
    d.prepare('update characters set x=?,z=?').run(x, z);
    await start();
    a = await join('stage', key);
    b = await join('card', key2);
  };
  const look = async (p = a) => {
    op(p, 'get');
    return (await p.take('veilPack')).b;
  };
  await start();
  a = await join('stage', key);
  let bag = await look();
  await stop();
  bag.gem = 120;
  bag.rune = 4;
  bag.done = [30, 9, 2];
  d.prepare('insert into veil_pack values(?,?,?)').run(a.id, 1, JSON.stringify(bag));
  await start();
  a = await join('stage', key);
  const read = async () => await a.take('veilPack');
  op(a, 'craft', { slot: 'neck', q: 4 });
  const s = await read();
  const id = s.b.gear[0].id;
  assert.equal(s.stamps, 370);
  assert.equal(s.gold, 485000);
  op(a, 'wear', { id });
  assert((await read()).stats.skill >= 15);
  op(a, 'drop', { ids: [id] });
  await a.take('veilNote', (m) => m.text.includes('卸下'));
  assert.equal((await read()).b.gear.length, 1);
  op(a, 'wear', { id });
  await read();
  op(a, 'reroll', { ids: [id] });
  const rerolled = await read();
  assert.equal(rerolled.stamps, 365);
  assert.equal(rerolled.b.gear[0].id, id);
  assert.equal(rerolled.b.gear[0].q, 4);
  // Rolls may repeat. Verify that the returned modifiers match the persisted ones.
  const persisted = JSON.parse(d.prepare('SELECT json FROM veil_pack WHERE owner=?').get(a.id).json);
  assert.deepEqual(persisted.gear[0].stats, rerolled.b.gear[0].stats);
  op(a, 'pin', { id });
  await read();
  op(a, 'salvage', { ids: [id] });
  assert((await read()).b.gear[0].lock);
  op(a, 'pin', { id });
  await read();
  op(a, 'salvage', { ids: [id] });
  assert.equal((await read()).b.gem, 95);
  op(a, 'craft', { slot: 'feet', q: 2 });
  const i = (await read()).b.gear[0].id;
  await move(8, 0);
  op(a, 'style', { id: 'archmage' });
  assert.equal((await read()).me.glory.title, 'archmage');
  op(a, 'style', { id: 'aurora' });
  assert.equal((await read()).me.glory.ring, 'aurora');
  await move(11, -8);
  op(a, 'claim', { n: 0 });
  const reward = await read();
  assert(reward.cosmetics.includes('archmage'));
  assert.equal(reward.me.glory.plus, 4);
  op(a, 'claim', { n: 0 });
  assert.equal((await read()).gold, reward.gold);
  await move(-11, -8);
  for (let i = 0; i < 3; i++) {
    op(a, 'upgrade', { id: 'dove', old: i ? 0 : -1, path: 0, lv: i });
    assert.equal((await read()).b.skills.dove.lv, i + 1);
  }
  op(a, 'upgrade', { id: 'dove', old: 0, path: 1, lv: 3 });
  assert.deepEqual((await read()).b.skills.dove, { lv: 3, path: 1 });
  await move(-11, 8);
  op(a, 'sell', { ids: [i, i] });
  assert.equal((await read()).b.gear.length, 1);
  op(a, 'invite', { to: b.id });
  const invite = await b.take('veilDeal');
  op(b, 'accept', { id: invite.id, rev: 0 });
  await b.take('veilDeal', (m) => !m.inviting);
  op(a, 'offer', { id: invite.id, rev: 1, ids: [i] });
  await b.take('veilDeal', (m) => m.rev === 2);
  b.ws.terminate();
  await a.take('veilDeal', (m) => m.ended);
  await move(-11, 8);
  assert.equal((await look()).gear[0].id, i);
  op(a, 'sell', { ids: [i] });
  assert.equal((await read()).b.gear.length, 0);
  op(a, 'recall');
  assert.equal((await read()).b.scroll, 0);
  await stop();
  d.close();
  console.log(
    'PASS craft, wear, locking, salvage, reroll, daily payout, cosmetics, respec, cancelled sale and NPC resale'
  );
});
