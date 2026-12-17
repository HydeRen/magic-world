'use strict';
const assert = require('node:assert/strict');
const DB = require('better-sqlite3');
const { run, start, stop, join, db } = require('./local-world.cjs');
const { create, PROTECT } = require('../server/squad');
const wait = require('node:timers/promises').setTimeout;
const squad = (p, op, args = {}) => p.send({ type: 'squad', op, ...args });
const op = (p, action, args = {}) => p.send({ type: 'veil', op: action, ...args });
const pickup = (p, id) => p.send({ type: 'pickup', itemId: id });
async function team(a, b) {
  squad(a, 'invite', { to: b.id });
  const m = await b.take('squadState', (e) => !!e.invite);
  squad(b, 'accept', { key: m.invite.key });
  await a.take('squadState', (e) => e.members.length === 2);
  await b.take('squadState', (e) => e.members.length === 2);
}
function rules() {
  const players = new Map(),
    events = new Map();
  let t = 100000;
  const s = create({ players, send: (id, m) => events.set(id, m), now: () => t });
  const add = (i) => {
    let p = { name: i, ws: i, identityId: i, room: 'world', hp: 1, state: 'alive' };
    players.set(i, p);
    return p;
  };
  const a = add('a'),
    b = add('b'),
    c = add('c');
  const invite = (q) => {
    s.handle(a, { op: 'invite', to: q.identityId });
    const key = events.get(q.ws)?.invite?.key;
    if (key) s.handle(q, { op: 'accept', key });
    t += 1600;
  };
  s.handle(a, {op:'invite',to:'b'});
  const old = events.get('b').invite;
  assert.equal(old.ms,30000);
  t += 30000;
  s.tick();
  assert(!events.get('b').invite);
  s.handle(a, {op:'invite',to:'b'});
  const fresh = events.get('b').invite;
  s.handle(b, {op:'decline',key:old.key});
  assert.equal(events.get('b').invite.key, fresh.key);
  s.handle(b, {op:'decline',key:fresh.key});
  assert(!events.get('b').invite);
  t += 1600;
  invite(b);
  assert(s.allowed(b, 'a', t + PROTECT));
  assert(!s.allowed(c, 'a', t + 1));
  assert(s.allowed(c, 'a', t));
  s.handle(b, { op: 'leave' });
  assert(!s.allowed(b, 'a', t + 1));
  invite(b);
  invite(c);
  invite(add('d'));
  invite(add('e'));
  invite(add('f'));
  assert(s.same('a', 'e'));
  assert(!s.same('a', 'f'));
  players.delete('a');
  s.tick();
  t += 89999;
  s.tick();
  assert(s.same('a', 'c'));
  t++;
  s.tick();
  assert(!s.same('a', 'c'));
  assert.equal(events.get('c').leader, 'b');
  s.handle(b, { op: 'kick', to: 'c' });
  assert(!s.same('b', 'c'));
}
run(async () => {
  rules();
  await start();
  const key = ['owner-local', 'helper-local', 'stranger-local'];
  const connect = async () => [
    await join('stage', key[0]),
    await join('card', key[1]),
    await join('mentalist', key[2]),
  ];
  let [a, b, c] = await connect();
  await stop();
  const d = new DB(db);
  d.prepare('UPDATE characters SET level=10,xp=910,x=-168,z=-111,hp=110,potions=0,gold=500').run();
  d.prepare('UPDATE characters SET pets_json=? WHERE identity_id=?').run(
    JSON.stringify({pets:{SA:{n:1,xp:45}},active:'SA',mode:'follow'}),c.id
  );
  const ins = d.prepare(
    "INSERT INTO pickups(id,type,value,x,z,created_at,expires_at,room,loot_owner) VALUES(?,?,?,-168,-111,?,?,'world',?)"
  );
  const now = Date.now();
  ins.run('protected', 'coin', 10, now, now + 120000, a.id);
  ins.run('public', 'coin', 10, now - PROTECT, now + 90000, a.id);
  ins.run('drug', 'potion', 1, now, now + 120000, a.id);
  const row = (p) => d.prepare('select gold,potions from characters where identity_id=?').get(p.id);
  const drop = (id, wild, age = 0) => {
    const o = wild === 'coin' ? { gold: 50, qty: {} } : { gold: 0, qty: { tonic: 1 } };
    const at = Date.now() - age;
    const g = {
      id,
      room: 'veil',
      owner: a.id,
      x: 0,
      z: 4,
      until: at + 120000,
      unlock: at + 30000,
      wild,
      label: wild,
      o: { ...o, items: [], ids: [] },
    };
    d.prepare('insert into veil_ground values(?,?,?)').run(id, g.until, JSON.stringify(g));
  };
  drop('big', 'coin');
  drop('bottle', 'tonic');
  drop('free', 'coin', 31000);
  await start();
  [a, b, c] = await connect();
  await team(a, b);
  pickup(c, 'protected');
  pickup(c, 'drug');
  pickup(c, 'public');
  await c.take('pickupResult', (m) => m.itemId === 'public');
  await wait(1150); // allow the stranger's pickup companion a full fetch cycle
  assert.deepEqual(row(c), { gold: 510, potions: 0 });
  assert.equal(d.prepare("SELECT count(*) n FROM pickups WHERE id in ('protected','drug')").get().n, 2);
  pickup(b, 'protected');
  pickup(a, 'protected');
  pickup(b, 'drug');
  await b.take('pickupResult', (m) => m.itemId === 'drug');
  assert.equal(row(a).gold + row(b).gold, 1010);
  assert.equal(row(b).potions, 1);
  const startGold = row(b).gold;
  for (const p of [a, b, c]) {
    op(p, 'travel');
    await p.take('veilTravel', (m) => m.enter);
  }
  for (const p of [a, b, c]) p.ws.terminate();
  await wait(120);
  [a, b, c] = await connect();
  squad(b, 'list');
  await b.take('squadState', (m) => m.leader === a.id && m.members.length === 2);
  op(c, 'take', { id: 'big' });
  await c.take('veilNote', (m) => m.text.includes('保护'));
  op(c, 'take', { id: 'free' });
  await c.take('veilPack', (m) => m.gold === 560);
  op(b, 'take', { id: 'bottle' });
  await b.take('veilPack', (m) => m.b.tonic === 1);
  op(b, 'take', { id: 'big' });
  op(b, 'take', { id: 'big' });
  await b.take('veilPack', (m) => m.gold === startGold + 50);
  assert.equal(row(b).gold, startGold + 50);
  assert.equal(d.prepare('select count(*) n from veil_ground').get().n, 0);
  await stop();
  await start();
  b = await join('card', key[1]);
  op(b, 'get');
  const pack = await b.take('veilPack');
  assert.equal(pack.b.tonic, 1);
  assert.equal(pack.gold, startGold + 50);
  d.close();
  console.log(
    'PASS owner, teammate, outsider, public pickup, single credit, 30s protection, team limits, leave, reconnect, leadership, both maps'
  );
});
