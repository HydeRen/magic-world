'use strict';
const assert = require('node:assert/strict');
const DB = require('better-sqlite3');
const R = require('../combat');
const { award, killLoot, islandPotion } = require('../server/progression');
const { run, start, stop, db, join } = require('./local-world.cjs');
const { setTimeout: wait } = require('node:timers/promises');
function levels() {
  assert.deepEqual(R.XP_FOR_LEVEL.slice(0, 11), [0, 0, 15, 40, 80, 140, 225, 340, 490, 680, 910]);
  const p = { level: 9, xp: 905, room: 'world' };
  assert.equal(award(p, 9999, true), 0);
  assert.equal(award(p, 100, false), 5);
  assert.equal(p.level, 10);
  for (const room of ['world', 'theater', 'encore-1', 'fate-1']) {
    p.room = room;
    assert.equal(award(p, 100, true), 0);
    assert.equal(award(p, 100, false), 0);
  }
  p.room = 'veil';
  assert.equal(award(p, 400, false), 0);
  for (const n of [300, 400, 500, 650, 800, 1000, 1200, 1450, 1700, 2000]) {
    const before = p.level;
    assert.equal(award(p, n - 1, true), n - 1);
    assert.equal(p.level, before);
    assert.equal(award(p, 1, true), 1);
    assert.equal(p.level, before + 1);
  }
  assert.equal(p.level, 20);
  assert.equal(p.xp, 10910);
  assert.equal(award(p, 6000, true), 0);
  assert.equal(R.power(R.classes.card, 20), R.power(R.classes.card, 10));
  const rolls = Array.from({ length: 100 }, (_, i) => i);
  for (const boss of [true, false])
    assert.equal(rolls.filter((i) => islandPotion(boss, () => i)).length, boss ? 25 : 5);
  for (let rank = 0; rank < 4; rank++) {
    const rewards = rolls.map((i) => killLoot(rank, 1, () => i));
    assert.equal(rewards.filter((r) => r.tonic).length, [4, 10, 25, 50][rank]);
    if (rank === 0)
      assert.deepEqual(
        [10, 50, 100].map((gold) => rewards.filter((r) => r.gold === gold).length),
        [70, 25, 5]
      );
  }
}
function battle() {
  const fake = new DB(':memory:'),
    real = Date.now,
    events = [];
  let t = 100000;
  Date.now = () => t;
  try {
    const p = {
      identityId: 'one',
      state: 'alive',
      room: 'veil',
      classId: 'card',
      glory: { stamps: 0 },
      gold: 0,
      potions: 2,
      hp: 1,
      level: 10,
      xp: 1209,
      x: 64,
      z: 1,
    };
    const v = require('../server/veil').create({
      db: fake,
      squad: require('../server/squad').create({ players: new Map(), send() {} }),
      players: new Map([[p.identityId, p]]),
      save() {},
      send: (_, m) => events.push(m),
      combat() {},
      publicCharacter: ({ level, xp }) => ({ level, xp }),
      driving: () => false,
      spirits: new Map(),
      baseHP: () => 163,
    });
    v.attach(p);
    p.vbag.tonic = 1;
    const drink = () => v.handle(p, { op: 'potion' });
    drink();
    assert.equal(p.vbag.tonic, 0);
    t += 2999;
    drink();
    assert.equal(p.potions, 2);
    t++;
    drink();
    assert.equal(p.potions, 1);
    v.tick();
    t += 100;
    v.tick();
    const m = events.findLast((e) => e.type === 'veilFrame').list.find((u) => u[7] === 0);
    assert(m);
    p.x = m[3];
    p.z = m[4];
    const atk = p.vstats.atk;
    p.vstats.atk = 5000;
    v.handle(p, { op: 'hit', target: m[0] });
    const payment = events.find((e) => e.type === 'veilExperience');
    assert(payment?.levelUp);
    assert.equal(p.gold, 0);
    const drops = events.findLast((e) => e.type === 'veilNear').drops;
    const coin = drops.find((d) => d.wild === 'coin');
    assert(coin && !coin.locked);
    v.handle(p, { op: 'take', id: coin.id });
    v.handle(p, { op: 'take', id: coin.id });
    assert.equal(p.gold, coin.value);
    assert.equal(p.level, 11);
    assert.equal(p.xp, 1209 + payment.xp);
    assert.equal(p.hp, 173);
    assert.equal(p.vstats.atk, atk + 1);
    // A real boss guarantees equipment. Full bags must not consume it or produce gems.
    t += 1000;
    p.x = 102;
    p.z = 0;
    v.tick();
    t += 100;
    v.tick();
    const leader = events.findLast((e) => e.type === 'veilFrame').list.find((u) => u[7] === 2);
    assert(leader);
    p.vstats.atk = 90000;
    p.wandId = 'wand-heart';
    v.handle(p, { op: 'hit', target: leader[0] });
    assert.equal(events.findLast((e) => e.type === 'veilFx' && e.tag === 'basic').fx, 'heart');
    const gear = events
      .findLast((e) => e.type === 'veilNear')
      .drops.find((g) => g.wild === 'gear' && g.q >= 2);
    assert(gear && gear.slot && !gear.locked);
    assert.equal(p.vbag.gear.length, 0);
    const old = fake.prepare('SELECT json FROM veil_ground WHERE id=?');
    const expected = JSON.parse(old.get(gear.id).json).o.items[0];
    p.x = gear.x;
    p.z = gear.z;
    p.vbag.gear = Array(48).fill({ id: 'test', slot: 'feet' });
    const gems = p.vbag.gem;
    const pickup = () => v.handle(p, { op: 'take', id: gear.id });
    pickup();
    assert.equal(p.vbag.gem, gems);
    assert(old.get(gear.id));
    p.vbag.gear = [];
    pickup();
    pickup();
    assert.equal(old.get(gear.id), undefined);
    assert.deepEqual(p.vbag.gear, [expected]);
    console.log('PASS real boss drop, wand FX, full bag retention, single pickup');
    const finalXP = p.xp;
    t += 5100;
    p.x = 0;
    p.z = 4;
    v.handle(p, { op: 'travel' });
    assert.equal(p.room, 'world');
    assert.equal(p.hp, 163);
    assert.equal(award(p, 500, false), 0);
    assert.equal(p.xp, finalXP);
  } finally {
    Date.now = real;
    fake.close();
  }
}
run(async () => {
  levels();
  battle();
  await start();
  const key = 'progression-local';
  await join('card', key);
  await stop();
  const d = new DB(db);
  d.prepare('UPDATE characters SET level=19,xp=10500,x=-168,z=-111,hp=5,potions=4').run();
  await start();
  let p = await join('card', key);
  assert.equal(p.character.level, 19);
  p.send({ type: 'potion' });
  p.send({ type: 'potion' });
  const used = await p.take('combat', (m) => m.character.potions === 3);
  const deadline = used.character.cooldowns.potion;
  assert(deadline > used.serverTime && deadline - used.serverTime <= 3000);
  p.send({ type: 'veil', op: 'travel' });
  await p.take('veilTravel', (m) => m.enter);
  p.ws.terminate();
  await wait(80);
  p = await join('card', key);
  assert.equal(p.character.room, 'veil');
  assert.equal(p.character.cooldowns.potion, deadline);
  p.send({ type: 'veil', op: 'potion' });
  p.send({ type: 'veil', op: 'get' });
  const pack = await p.take('veilPack');
  assert.equal(pack.me.potions, 3);
  assert.equal(pack.stats.hp, 253);
  await wait(Math.max(0, deadline - Date.now()) + 60);
  p.send({ type: 'veil', op: 'potion' });
  await p.take('veilPack', (m) => m.me.potions === 2);
  p.send({ type: 'veil', op: 'travel' });
  await p.take('veilTravel', (m) => !m.enter);
  await stop();
  await start();
  p = await join('card', key);
  assert.equal(p.character.room, 'world');
  assert.equal(p.character.level, 19);
  assert.equal(p.character.xp, 10500);
  assert.equal(p.character.potions, 2);
  d.close();
  console.log(
    'PASS island cap, mainland levels 10–20, loot probabilities, kill rewards, cooldown, reconnect, return'
  );
});
