'use strict';
const R = require('../combat');
const { randomInt } = require('node:crypto');

// A delayed island kill may arrive after a map transfer. Check source AND room.
function award(p, amount, mainland) {
  if (!p || !Number.isSafeInteger(amount) || amount <= 0) return 0;
  const level = R.clampLevel(p.level);
  if (mainland ? p.room !== 'veil' || level < R.ISLAND_CAP : p.room === 'veil' || level >= R.ISLAND_CAP) return 0;
  const cap = mainland ? R.MAX_LEVEL : R.ISLAND_CAP;
  const start = Math.max(R.XP_FOR_LEVEL[level], p.xp || 0);
  p.level = level;
  p.xp = Math.min(start + amount, R.XP_FOR_LEVEL[cap]);
  while (p.level < cap && p.xp >= R.XP_FOR_LEVEL[p.level + 1]) p.level++;
  return p.xp - start;
}

const islandPotion = (boss, roll = randomInt) => roll(100) < (boss ? 25 : 5);

function killLoot(rank, zone, roll = randomInt) {
  // One visual per denomination, irrespective of the number of coins.
  const n = roll(100);
  const coin = n < 70 ? 10 : n < 95 ? 50 : 100;
  const gold = [coin, 100 + coin, 750, 3000][rank];
  const xp = rank === 3 ? 360 : (zone + 3) * [2, 8, 30][rank];
  return { gold, xp, tonic: roll(100) < [4, 10, 25, 50][rank] };
}

module.exports = { award, islandPotion, killLoot };
