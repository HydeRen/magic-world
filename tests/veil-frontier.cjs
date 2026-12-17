'use strict';
const assert = require('node:assert/strict');
const C = require('../veil-core'),
  battle = require('../server/veil-battle');
const spots = battle.population();
assert.deepEqual(battle.population(), spots);
assert.equal(spots.filter((m) => m.rank === 2).length, 9);
for (const q of spots) {
  assert(C.free(q.x, q.z) && Math.max(Math.abs(q.x), Math.abs(q.z)) >= 49);
  assert(C.monsters[q.k] && q.tier >= 1 && q.tier <= 5);
}
for (const z of C.frontiers) {
  const pack = spots.filter((q) => Math.hypot(q.x - z.x, q.z - z.z) < 50);
  assert(pack.some((q) => q.rank === 2 && q.edge === 2));
  assert(pack.some((q) => q.rank === 1));
  assert(new Set(pack.map((q) => q.k)).size >= 3);
}
let worst = 0,
  peak = 0,
  samples = 0;
for (let x = -315; x <= 315; x += 5)
  for (let z = -315; z <= 315; z += 5) {
    if (C.safe({ x, z })) continue;
    let nearby = 0,
      d2 = Infinity;
    for (const p of spots) {
      const dd = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (dd < 51 ** 2) nearby++;
      d2 = Math.min(d2, dd);
    }
    samples++;
    worst = Math.max(worst, Math.sqrt(d2));
    peak = Math.max(peak, nearby);
  }
console.log({ count: spots.length, samples, worst, peak });
assert(worst < 32 && peak < 36);
const p = {
  identityId: 'T',
  classId: 'stage',
  room: 'veil',
  hp: 300,
  maxHp: 300,
  x: 234,
  z: -211,
  level: 20,
  vstats: { atk: 58, def: 70, crit: 0 },
  vbag: { skills: {} },
};
let frame, hit;
const engine = battle({
  players: new Map([['T', p]]),
  here: () => true,
  send: (_, m) => {
    if (m.type === 'veilFrame') frame = m;
    if (m.type === 'veilFx' && m.tag === 'basic') hit = m.id;
  },
  note() {},
});
const t = Date.now();
engine.tick(t);
engine.tick(t + 100);
const lord = frame.list.find((a) => a[7] === 2);
assert(lord[2].includes('深境') && lord[6] > 13750);
assert(frame.list.some((q) => Math.hypot(q[3] - p.x, q[4] - p.z) < 14));
engine.act(p, { op: 'hit', target: 999999 });
assert.equal(hit, undefined, 'stale target may not redirect attacks');
engine.act(p, { op: 'hit', target: lord[0] });
assert.equal(hit, lord[0]);
console.log('PASS field coverage, regional variety, safe zone, far boss and explicit target');
