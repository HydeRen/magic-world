'use strict';
(function () {
  const gate = { x: -168, z: -111 };
  const zones = [
    ['幻术小镇', 0, 0],
    ['迷雾草原', 95, 0],
    ['远古石碑', 0, -108],
    ['幽灵港口', -136, 132],
    ['亡魂洞穴', 55, 188],
    ['精灵遗迹', -216, -36],
  ].map(([name, x, z], id) => ({ id, name, x, z }));
  const frontiers = [
    { name: '霜晶岗哨', x: 226, z: -225 },
    { name: '赤砂营地', x: 244, z: 192 },
    { name: '暗潮礁岸', x: -239, z: 235 },
    { name: '暮影哨塔', x: -185, z: -244 },
  ];
  const structures = [
    ['魔法学院', -11, -13, 'spire', 'skill'],
    ['冒险者公会', 11, -13, 'hall', 'quest'],
    ['铁匠铺', -13, 0, 'forge', 'forge'],
    ['神秘商店', 13, 0, 'shop', 'shop'],
    ['交易所', -11, 13, 'hall', 'sell'],
    ['月桂酒馆', 11, 13, 'inn', 'heal'],
    ['星辉教堂', -27, 6, 'church', 'heal'],
    ['传送塔', 27, -6, 'spire', 'exit'],
  ];
  for (let i = 0; i < 4; i++)
    for (let side of [-1, 1]) {
      structures.push(['', side * [-27, -26, -13, -5][i], [-10, -24, -27, -26][i], i % 2 ? 'loft' : 'home']);
      structures.push(['', side * [27, 26, 13, 5][i], [10, 24, 27, 26][i], i % 2 ? 'home' : 'loft']);
    }
  const houses = structures.map(([name, x, z, kind, role], i) => {
    const angle = Math.abs(x) > Math.abs(z) ? (-Math.sign(x) * Math.PI) / 2 : z > 0 ? Math.PI : 0;
    return {
      name,
      x,
      z,
      kind,
      role,
      i,
      angle,
      nx: Math.round(x + 5 * Math.sin(angle)),
      nz: Math.round(z + 5 * Math.cos(angle)),
    };
  });
  const walls = houses.map((b) => [b.x, b.z, 3.45, 3.45]);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) walls.push([s * 36, t * 21, 0.7, 15], [s * 21, t * 36, 15, 0.7]);
  function height(x, z) {
    const fade = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 40) / 32));
    return fade * (1.55 * Math.sin(x * 0.045) * Math.cos(z * 0.056) + 1.2 * Math.sin((x + z) * 0.029));
  }
  const safe = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 40;
  function free(x, z) {
    return (
      Math.max(Math.abs(x), Math.abs(z)) < 316 &&
      (Math.max(Math.abs(x), Math.abs(z)) > 38 ||
        !walls.some(([a, b, w, d]) => Math.abs(a - x) < w + 0.42 && Math.abs(b - z) < d + 0.42))
    );
  }
  const slots = {
    hat: '帽子',
    neck: '项链',
    charm: '护符',
    wand: '武器',
    robe: '衣服',
    left: '左戒',
    right: '右戒',
    feet: '靴子',
  };
  const stats = {
    atk: '攻击',
    def: '护甲',
    hp: '生命',
    skill: '技能%',
    crit: '暴击%',
    cd: '冷却%',
    speed: '移速%',
  };
  const paths = {
    fan: ['千手开扇 · 周身扫击', '刀锋开扇 · 三段流血'],
    pull: ['群体拉牌 · 至多五只', '暴力拉牌 · 拉回并眩晕'],
    forced: ['绝对强选 · 最高四倍', '连续强选 · 最多三次双倍'],
    doubleFlip: ['超级双翻 · 提高概率', '极速双翻 · 双翻加攻速'],
    dove: ['群鸽齐飞 · 攻击多个目标', '巨型出鸽 · 重击眩晕'],
    bonfire: ['地狱之火 · 范围与时长', '爆裂之火 · 结束时爆炸'],
    snowfall: ['暴风雪 · 大范围减速', '绝对零度 · 范围冰冻'],
    ribbon: ['死亡缠绕 · 攻防削弱', '魔术牢笼 · 群体定身'],
    foretell: ['双重预言 · 连闪两次', '反向预言 · 闪避反伤'],
    hypnosis: ['集体催眠 · 群体沉睡', '深度催眠 · 承受一次攻击'],
    suggestion: ['群体暗示 · 周围友方回血', '强力暗示 · 自疗最高35%'],
    summon: ['火灵 · 范围灼烧', '水灵 · 减速并治疗'],
  };
  const prices = [
    [5000, 5],
    [15000, 10],
    [30000, 20],
    [5000, 3],
  ];
  const monsters = ['Goblin', 'Gremlin', 'GiantToad', 'Orc', 'OrcArcher', 'StoneGolem', 'OrcCaptain'];
  const quality = ['普通', '精良', '稀有', '史诗', '传说'];
  // Slot levels stay with the character when an item is replaced or traded.
  const upgrades = {
    wand: ['atk', 2],
    hat: ['def', 2],
    robe: ['hp', 10],
    left: ['atk', 1],
    right: ['crit', 1],
    feet: ['speed', 1],
    neck: ['skill', 1],
    charm: ['hp', 6],
  };
  const core = {
    upgrades,
    frontiers,
    gate,
    zones,
    houses,
    walls,
    height,
    free,
    safe,
    slots,
    stats,
    paths,
    prices,
    monsters,
    quality,
  };
  if (typeof module !== 'undefined') module.exports = core;
  else globalThis.Veil = core;
})();
