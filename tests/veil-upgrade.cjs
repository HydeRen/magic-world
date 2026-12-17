'use strict';
const { run, start, stop, db, join } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
const { makeItem } = require('../server/veil'),
  C = require('../veil-core');
run(async () => {
  const key = 'test-forge-32';
  await start();
  let a = await join('stage', key);
  const request = async (op, fields = {}) => {
    a.send({ type: 'veil', op, ...fields });
    return a.take('veilPack');
  };
  const enhance = (slot, level) => request('enhance', { slot, level });
  const b = (await request('get')).b;
  delete b.enhance;
  await stop();
  const d = new DB(db);
  const gear = {
    owned: ['wand-heart', 'wand-nova', 'hat-heart', 'robe-heart'],
    wandId: 'wand-heart',
    hatId: 'hat-heart',
    robeId: 'robe-heart',
    glory: { plus: 3, stamps: 400, bought: ['rose'] },
  };
  d.prepare('update characters set level=10,gold=1500000,gear_json=?').run(JSON.stringify(gear));
  for (const slot of ['feet', 'neck', 'left', 'right', 'charm']) {
    const i = makeItem(slot, 0);
    b.gear.push(i);
    b.wear[slot] = i.id;
  }
  d.prepare('insert or replace into veil_pack values(?,?,?)').run(a.id, 1, JSON.stringify(b));
  const move = async (room, x, z) => {
    await stop();
    d.prepare('update characters set room=?,hall=?,x=?,z=?').run(room, +(room === 'veil'), x, z);
    await start();
    a = await join('stage', key);
    return request('get');
  };
  let m = await move('world', -14, 69);
  assert.equal(m.me.glory.plus, 3);
  assert.equal(m.catalog.fashions.length, 14);
  assert.equal(m.catalog.fashions.find((i) => i.id === 'ace').requirements.length, 4);
  assert.equal((await request('buyFashion', { id: 'ace' })).gold, m.gold);
  assert.equal((await request('buyFashion', { id: 'ember' })).gold, m.gold - 10000);
  m = await request('appearance', { action: 'buy', id: 'sigil' });
  assert.equal(m.me.glory.ring, 'sigil');
  assert.equal(m.stamps, 392);
  assert.equal(m.gold, 1470000);
  for (const k of Object.keys(C.upgrades).filter((k) => k !== 'wand'))
    assert.equal((await enhance(k, 0)).gold, m.gold);
  const first = await enhance('wand', 3);
  assert.equal(first.me.glory.plus, 4);
  assert.equal(first.stats.atk, m.stats.atk + 2);
  assert.equal(first.stamps, 385);
  assert.equal(first.gold, 1445000);
  assert.equal((await enhance('wand', 3)).gold, first.gold);
  m = await move('veil', 0, 4);
  assert.equal((await enhance('wand', 4)).gold, m.gold);
  assert.equal((await request('appearance', { action: 'buy', id: 'royal' })).gold, m.gold);
  assert.equal((await request('appearance', { action: 'wear', id: 'rose' })).me.glory.trail, 'rose');
  assert.equal((await request('appearance', { action: 'clear', slot: 'trail' })).me.glory.trail, '');
  assert.equal((await request('appearance', { action: 'wear', id: 'royal' })).me.glory.ring, 'sigil');
  assert.equal((await request('fashion', { id: 'ember' })).me.fashionId, 'ember');
  const shop = await move('veil', 8, 0);
  const buyRing = () => request('style', { id: 'aurora', buy: true });
  assert.equal((await buyRing()).stamps, shop.stamps - 40);
  assert.equal((await buyRing()).me.glory.ring, 'aurora');
  assert.equal((await request('appearance', { action: 'clear', slot: 'ring' })).me.glory.ring, '');
  const original = await move('veil', -8, 0);
  m = original;
  for (const k of Object.keys(C.upgrades)) {
    for (let i = k === 'wand' ? 4 : 0; i < 5; i++) {
      const prev = m;
      m = await enhance(k, i);
      assert.equal(k === 'wand' ? m.me.glory.plus : m.b.enhance[k], i + 1, k);
      const [stat, add] = C.upgrades[k];
      assert.equal(m.stats[stat], prev.stats[stat] + add, k);
    }
    assert.equal((await enhance(k, 5)).gold, m.gold);
  }
  assert.equal(m.gold, 700000);
  assert.equal(m.stamps, 167);
  assert(m.catalog.owned.includes('hand'));
  const same = await request('base', { slot: 'wand', id: 'wand-nova' });
  assert.equal(same.me.glory.plus, 5);
  const takeOff = await request('wear', { id: b.wear.neck });
  assert.equal(takeOff.stats.skill, 0);
  assert.equal(takeOff.b.enhance.neck, 5);
  assert.equal((await request('wear', { id: b.wear.neck })).stats.skill, m.stats.skill);
  const persisted = await move('veil', -8, 0);
  assert.deepEqual(persisted.b.enhance, m.b.enhance);
  assert.equal(persisted.me.glory.plus, 5);
  a.send({ type: 'veil', op: 'travel' });
  await a.take('veilTravel', (v) => !v.enter);
  const home = await request('get');
  assert.equal(home.stats.skill, 0);
  assert.equal(home.stats.hp, first.stats.hp);
  assert.equal(home.stats.def, first.stats.def);
  assert.equal(home.me.glory.plus, 5);
  assert.equal(home.b.enhance.robe, 5);
  a.send({ type: 'veil', op: 'travel' });
  await a.take('veilTravel', (v) => v.enter);
  assert.deepEqual((await request('get')).stats, persisted.stats);
  await stop();
  d.prepare('delete from veil_pack').run();
  d.prepare('update characters set gold=0').run();
  m = await move('veil', -8, 0);
  assert.equal((await enhance('hat', 0)).b.enhance.hat, undefined);
  const inside = await move('theater', 0, 0);
  assert.equal(inside.catalog.fashions.length, 14);
  a.send({ type: 'veil', op: 'enhance', slot: 'wand', level: 0 });
  await a.take('veilNote', (v) => v.text.includes('室外'));
  d.close();
  console.log(
    'PASS island restrictions, catalog, limited looks, all eight +5, costs, stale requests, unequip, restart, return trip'
  );
});
