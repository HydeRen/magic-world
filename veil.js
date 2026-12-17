import * as T from 'three';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '/skeleton.js';
import { build, label } from './veil-map.js';
import { createUI } from './veil-ui.js';
import { dress, performer } from './wardrobe.js?v=12-quality';
import { styleActor, dropStyle } from './regalia.js?v=22';
import { cardView } from './flying-card.js?v=4';
const $ = (id) => document.getElementById(id),
  R = MagicCombat,
  C = Veil,
  D = R.range,
  pi = Math.PI;
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 800;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(55, 1, 0.15, 135);
const render = new T.WebGLRenderer({ canvas: $('land'), antialias: !mobile, powerPreference: 'low-power' });
function resize() {
  const w = innerWidth,
    h = innerHeight;
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  render.setPixelRatio(
    Math.min(devicePixelRatio, mobile ? 1.3 : 1.7, Math.sqrt((mobile ? 900000 : 2400000) / (w * h)))
  );
  render.setSize(w, h, false);
}
resize();
addEventListener('resize', resize);
scene.background = new T.Color(0xffdfbd);
scene.fog = new T.Fog(0xfad6cd, 30, 93);
const sun = new T.DirectionalLight(0xffebc7, 2.02);
sun.position.set(8, 16, 6);
scene.add(sun, new T.HemisphereLight(0xfff7ff, 0xc4acc9, 1.8));
const cull = build(scene),
  unit = new T.OctahedronGeometry(0.43),
  disc = new T.CircleGeometry(1, 16);
const shadowMat = new T.MeshBasicMaterial({ color: 0x272040, opacity: 0.23, transparent: true, depthWrite: false });
const p = { x: 0, z: 4, rot: pi },
  clock = new T.Clock(),
  actors = new Map(),
  mobs = new Map(),
  assets = new Map(),
  effects = [],
  ranges = [],
  loot = new Map(),
  keys = new Set();
const glow = document.createElement('canvas');
glow.width = glow.height = 64;
const ctx = glow.getContext('2d'),
  gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
gradient.addColorStop(0, 'white');
gradient.addColorStop(1, 'transparent');
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 64, 64);
const glowTex = new T.CanvasTexture(glow);
let lockedTarget,
  tapped,
  sock,
  me,
  pack,
  frame = {},
  hero,
  angle = 0,
  pitch = 0.37,
  running = true,
  joystick = [0, 0],
  moving = false,
  held = false,
  follow,
  interact,
  vy = 0,
  jump = 0,
  sent = 0,
  toastTimer,
  aim,
  ending = false;
function notice(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 3200);
}
const send = (m) => {
  if (sock?.readyState === 1) sock.send(JSON.stringify(m));
};
const ui = createUI({
  send,
  notice,
  onPack: (m) => {
    pack = m;
    me = m.me;
    const lv = R.clampLevel(me.level),
      start = R.XP_FOR_LEVEL[lv];
    const need = lv < R.MAX_LEVEL ? R.XP_FOR_LEVEL[lv + 1] - start : 0;
    const made = Math.max(0, me.xp - start);
    $('growth').firstElementChild.style.width = (need ? (100 * made) / need : 100) + '%';
    $('growth').lastElementChild.textContent =
      'Lv.' + lv + (need ? ' · ' + made + ' / ' + need + ' 经验' : ' · 满级');
    if (hero) {
      hero.target = me;
      dress(hero, { ...me, robeColor: me.color });
    }
  },
  guide: (z) => {
    follow = z;
  },
});
function ground(x, z) {
  return C.height(x, z);
}
function actor(g, npc = false) {
  const w = performer(g.color, label(g.name || '', npc ? '#8ffff2' : '#fff4cd'), false);
  dress(w, { ...g, robeColor: g.color });
  if (npc) w.label.visible = false;
  else w.label.scale.multiplyScalar(0.72);
  w.shadow = new T.Mesh(disc, shadowMat);
  w.shadow.rotation.x = -pi / 2;
  w.shadow.position.y = 0.055;
  w.shadow.scale.set(0.67, 0.48, 1);
  w.root.add(w.shadow);
  scene.add(w.root);
  w.root.position.set(g.x, ground(g.x, g.z), g.z);
  w.target = g;
  return w;
}
const merchants = C.houses
  .filter((b) => b.role)
  .map((b) => {
    const w = actor(
      {
        x: b.nx,
        z: b.nz,
        name: b.name,
        classId: ['stage', 'mentalist', 'card'][b.i % 3],
        gender: b.i % 2 ? 'male' : 'female',
        color: [0x613586, 0x275585, 0x843a35, 0x1d7978][b.i % 4],
      },
      true
    );
    w.root.rotation.y = b.angle;
    return w;
  });
function freeLabel(l) {
  l.removeFromParent();
  l.material.map.dispose();
  l.material.dispose();
}
function fade(w) {
  dropStyle(w);
  w.root.removeFromParent();
  w.pet?.dispose();
  w.suitMat?.dispose();
  (w.fashion || w.bunny)?.release();
  freeLabel(w.label);
  w.sp?.material.dispose();
}
function pose(w, t, dt, pos, move) {
  w.glory = w.target.glory;
  w.effectKey = R.effectFor(w.target.classId, w.target.wandId);
  styleActor(w, scene, t, D(p, pos), move);
  const f = w.fashion || w.bunny;
  if (f) f.tick(dt, false, move, running, false);
  else {
    const a = move ? Math.sin(12 * t) * 0.54 : 0;
    w.body.position.y = move ? Math.abs(a) * 0.17 : Math.sin(3 * t) * 0.018;
    w.boots.forEach((b, j) => (b.position.z = 0.14 + (j ? 1 : -1) * a * 0.55));
    w.arm.rotation.x = w.anim > t ? -1.4 : a;
    w.offArm.rotation.x = -a;
  }
  if (w.sp) {
    w.sp.position.set(1.1, 2 + Math.sin(t * 3) * 0.21, 0.2);
    w.sp.rotation.y = t * 2;
  }
  w.pet?.update(
    t,
    dt,
    cam,
    { ...pos, y: ground(pos.x, pos.z), moving: move },
    0.4,
    false,
    mobile,
    (id) => mobs.get(id)?.node.position
  );
}
function crowd(list) {
  const ids = new Set(list.map((x) => x.id));
  for (const [id, w] of actors)
    if (!ids.has(id)) {
      fade(w);
      actors.delete(id);
    }
  for (const g of list) {
    let w = actors.get(g.id);
    if (!w) {
      w = actor(g);
      actors.set(g.id, w);
    }
    w.target = g;
    dress(w, { ...g, robeColor: g.color });
  }
}
const loader = new GLTFLoader(),
  frustum = new T.Frustum(),
  vp = new T.Matrix4(),
  sphere = new T.Sphere(new T.Vector3(), 2.8);
// Embedded GLB textures use the image pipeline allowed by the site's img-src policy.
loader.register((parser) => {
  parser.textureLoader = new T.TextureLoader();
  return { name: 'veilEmbeddedImages' };
});
function model(k) {
  if (!assets.has(k))
    assets.set(
      k,
      loader.loadAsync('/veil/' + C.monsters[k] + '.glb').catch(() => null)
    );
  return assets.get(k);
}
function detail(m) {
  if (m.loading) return;
  m.loading = true;
  model(m.k).then((g) => {
    if (!g || mobs.get(m.id) !== m) return;
    const a = clone(g.scene),
      box = new T.Box3().setFromObject(a),
      s = 1.75 / Math.max(0.1, box.max.y - box.min.y);
    a.scale.multiplyScalar(s);
    a.position.y -= box.min.y * s;
    a.traverse((n) => {
      if (n.isMesh && !Array.isArray(n.material) && n.material.color) {
        n.material = n.material.clone();
        n.material.color.setHex([0xffffff, 0xffb8cc, 0xded2ff, 0xaaffee, 0x92beff, 0xe8a5ff][m.zone]);
        if (m.rank) n.material.emissive.setHex([0, 0x4c2200, 0x4a0c40, 0x640021][m.rank]);
        n.userData.tint = true;
      }
    });
    m.model = a;
    m.node.add(a);
    const anim = g.animations.find((a) => /walk|run/i.test(a.name)) || g.animations[0];
    if (anim) {
      m.mixer = new T.AnimationMixer(a);
      m.mixer.clipAction(anim).play();
    }
  });
}
function sync(frame) {
  const ids = new Set();
  for (const [id, k, name, x, z, hp, max, rank, zone, trait, status, cast] of frame.list) {
    ids.add(id);
    let m = mobs.get(id);
    const title = (status ? status + ' · ' : '') + name + (trait ? ' · ' + trait : '');
    if (!m) {
      const node = new T.Group(),
        small = new T.Mesh(
          unit,
          new T.MeshLambertMaterial({ color: [0x845aaa, 0xefb04e, 0xfc695d, 0xe73589][rank] })
        );
      small.position.y = 1;
      small.scale.set(1.5, 2.3, 1.5);
      node.add(small);
      node.scale.setScalar([1, 1.2, 1.65, 2.1][rank]);
      node.position.set(x, ground(x, z), z);
      scene.add(node);
      m = { id, k, node, small, rank, zone };
      mobs.set(id, m);
    }
    if (m.title !== title) {
      if (m.lab) freeLabel(m.lab);
      m.title = title;
      m.lab = label(title, rank ? '#ffe689' : '#ffbbb9', 1.2);
      m.lab.position.y = 3.1;
      m.node.add(m.lab);
    }
    Object.assign(m, { x, z, hp, max, cast });
  }
  for (const [id, m] of mobs)
    if (!ids.has(id)) {
      m.node.removeFromParent();
      freeLabel(m.lab);
      m.small.material.dispose();
      m.mixer?.stopAllAction();
      m.model?.traverse((n) => {
        if (n.userData.tint) n.material.dispose();
        if (n.isSkinnedMesh) n.skeleton.dispose();
      });
      mobs.delete(id);
    }
  for (const [id, sp, a, card] of frame.allies) {
    const w = id === me.id ? hero : actors.get(id);
    if (!w) continue;
    if (sp && !w.sp) {
      w.sp = new T.Mesh(unit, new T.MeshBasicMaterial());
      w.root.add(w.sp);
    }
    if (w.sp) {
      w.sp.visible = !!sp;
      w.sp.material.color.setHex(a > 0 ? 0xff6533 : a < 0 ? 0x40cfff : 0xc995ff);
    }
    if ((w.root.visible || !card) && w.card !== card) {
      w.pet?.dispose();
      w.card = card;
      w.pet = card ? cardView(card, scene, glowTex) : null;
    }
  }
  if (frame.down) {
    p.x = 0;
    p.z = 6;
    held = false;
    keys.clear();
  }
  $('life').firstElementChild.style.width = (100 * frame.hp) / frame.max + '%';
  $('life').lastElementChild.textContent = frame.down
    ? '返回小镇中…'
    : frame.hp + ' / ' + frame.max + (frame.fore ? '   预言 ×' + frame.fore : '');
  const cd = Math.max(0, Math.ceil((frame.potionUntil - frame.t) / 1000));
  $('heal').textContent = cd ? cd + '秒' : '喝药';
  $('heal').disabled = !!cd || frame.down;
  const cs = R.skills[me.classId];
  cs.forEach((s, i) => {
    const left = Math.ceil((frame.cd[i + 1] - frame.t) / 1000);
    $('skills').children[i].textContent = left > 0 ? s.name + '\n' + left : s.name;
  });
}
// Rewards are already committed by the server. A lost connection cannot lose or duplicate the coins.
const coinMats = new Map(),
  coinBursts = [];
function coinMaterial(value) {
  if (coinMats.has(value)) return coinMats.get(value);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const fill = c.createLinearGradient(0, 0, 44, 128);
  fill.addColorStop(0, '#fffbd4');
  fill.addColorStop(0.45, '#ffdb48');
  fill.addColorStop(1, '#df7712');
  function circle(radius, color, line) {
    c.beginPath();
    c.arc(64, 64, radius, 0, pi * 2);
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = line || 1;
    if (line) c.stroke();
    else c.fill();
  }
  circle(62, '#9d5112');
  circle(58, fill);
  circle(49, '#ffe98e', 4);
  circle(45, '#ad6715', 2);
  c.textAlign = 'center';
  c.font = '900 44px sans-serif';
  c.fillStyle = '#633605';
  c.fillText(value, 64, 80, 82);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.SpriteMaterial({ map, depthWrite: false });
  coinMats.set(value, mat);
  return mat;
}
function removeBurst(i) {
  const a = coinBursts.splice(i, 1)[0];
  for (const coin of a.coins) coin.removeFromParent();
}
const recentLoot = { until: 0, gold: 0, xp: 0, tonic: 0 };
function showLoot(m) {
  if (m.levelUp) notice('升到 ' + me.level + ' 级 · 生命已回满' + (me.level === R.MAX_LEVEL ? ' · 已满级' : ''));
  if (coinBursts.length >= 8) removeBurst(0);
  // Keep the receipt readable even for kills outside the viewport.
  if (clock.elapsedTime >= recentLoot.until) recentLoot.gold = recentLoot.xp = recentLoot.tonic = 0;
  recentLoot.gold += m.gold;
  recentLoot.xp += m.xp;
  if (m.tonic) recentLoot.tonic++;
  recentLoot.until = clock.elapsedTime + 2.2;
  const coins = [];
  let remaining = m.gold;
  for (const value of [100, 50, 10]) {
    if (remaining < value) continue;
    const count = Math.floor(remaining / value);
    remaining %= value;
    for (let i = 0; i < Math.min(3, count); i++) {
      const coin = new T.Sprite(coinMaterial(value));
      coin.userData.size = value === 100 ? 1.28 : value === 50 ? 1.02 : 0.76;
      coins.push(coin);
      scene.add(coin);
    }
  }
  coinBursts.push({ coins, start: clock.elapsedTime, x: m.x, z: m.z, y: ground(m.x, m.z) });
}
function collectCoins(t) {
  for (let i = coinBursts.length - 1; i >= 0; i--) {
    const { coins, start, x, z, y } = coinBursts[i],
      a = t - start;
    if (a >= 1.85) {
      removeBurst(i);
      continue;
    }
    for (let j = 0; j < coins.length; j++) {
      const coin = coins[j];
      const phase = Math.max(0, a - j * 0.055);
      const bounce = Math.min(1, phase / 0.56);
      const fly = Math.min(1, Math.max(0, (phase - 0.85) / 0.62)) ** 2;
      const offset = (j - (coins.length - 1) / 2) * 1.17 * bounce;
      coin.visible = fly < 1;
      coin.scale.setScalar(coin.userData.size * (1 - fly * 0.8));
      coin.position.set(
        x + offset * Math.cos(angle),
        y + 0.7 + 1.15 * Math.sin(pi * bounce),
        z - offset * Math.sin(angle)
      );
      coin.position.lerp(hero.root.position, fly);
      coin.position.y += 1.2 * fly + Math.sin(fly * pi);
    }
  }
}

function fx(m) {
  const w = m.from === me.id ? hero : actors.get(m.from);
  if (w) {
    w.anim = clock.elapsedTime + 0.3;
    (w.fashion || w.bunny)?.cue('Attack');
    if (m.tag === '牌灵') w.pet?.launch({ ...m, targetId: m.id, ms: 270 });
  }
  if (m.from === me.id) MagicSounds.skill(m.tag);
  if (m.id === me.id && m.n) MagicSounds.play('hurt');
  if (effects.length >= 18) return;
  const col =
    m.tag === '治疗' || m.tag === '水灵'
      ? '#65ffe4'
      : m.tag === '受击'
        ? '#ff8275'
        : m.tag === '火灵'
          ? '#ff9734'
          : '#ffe790';
  const l = label(
    m.n
      ? '−' + m.n
      : {
          basic: '',
          dove: '出鸽',
          ribbon: '彩带',
          bonfire: '吞火',
          suggestion: '暗示',
          snowfall: '雪花纸',
          summon: '通灵',
          fan: '开扇',
          pull: '拉牌',
          forced: '强选',
          doubleFlip: '双翻',
          hypnosis: '催眠',
          foretell: '预言',
        }[m.tag] || m.tag,
    col,
    1.35
  );
  const at = new T.Vector3(m.x, ground(m.x, m.z) + 1.4, m.z);
  const key = m.tag === 'basic' ? R.effectFor(w?.target.classId, w?.target.wandId) : '';
  const glyph = { heart: '♥', star: '★', lightning: 'ϟ', moon: '☾' }[key];
  const mote = glyph
    ? label(glyph, '#' + R.effects[key].color.toString(16).padStart(6, '0'), 1.3)
    : new T.Mesh(unit, new T.MeshBasicMaterial({ color: R.effects[key]?.color || col }));
  const ring =
    m.size > 1
      ? new T.Mesh(
          new T.RingGeometry(0.85, 1, 24),
          new T.MeshBasicMaterial({ transparent: true, color: col, side: T.DoubleSide })
        )
      : null;
  if (ring) {
    ring.rotation.x = -pi / 2;
    ring.position.copy(at);
    ring.position.y -= 1.23;
    scene.add(ring);
  }
  const start = (w?.root.position || at).clone();
  start.y += 1.5;
  scene.add(l, mote);
  effects.push({ l, mote, at, start, ring, glyph, t: clock.elapsedTime, size: m.size });
}
function rings() {
  let count = 0;
  function circle(x, z, s, c) {
    if (!ranges[count]) {
      const a = new T.Mesh(
        new T.RingGeometry(0.79, 1, 32),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.86, depthTest: false, depthWrite: false })
      );
      a.rotation.x = -pi / 2;
      scene.add(a);
      ranges.push(a);
    }
    const a = ranges[count++];
    a.visible = true;
    a.position.set(x, ground(x, z) + 0.15, z);
    a.scale.setScalar(s);
    a.material.color.setHex(c);
  }
  for (const m of mobs.values()) if (m.cast) circle(...m.cast, 0xff283a);
  for (const [x, z, s, red] of frame.fields || []) circle(x, z, s, red ? 0xff2742 : 0xffa433);
  if (aim) circle(aim.x, aim.z, 1, 0xffe66a);
  for (let i = count; i < ranges.length; i++) ranges[i].visible = false;
}
function route() {
  const places = [...C.zones].sort((a, b) => D(p, a) - D(p, b)),
    z = C.safe(p) ? C.zones[0] : places[0];
  $('place').textContent =
    (z.id ? z.name : C.safe(p) ? z.name : '旷野') + '  ·  ' + Math.round(p.x) + ', ' + Math.round(p.z);
  const b = C.houses.filter((b) => b.role && Math.hypot(b.nx - p.x, b.nz - p.z) < 4.7)[0];
  let msg = '';
  if (b) {
    msg = 'E · ' + b.name + (b.role === 'exit' ? ' · 返回魔术岛' : b.role === 'heal' ? ' · 治疗' : '');
    interact = () =>
      ['exit', 'heal'].includes(b.role) ? ui.issue(b.role === 'exit' ? 'travel' : 'heal') : ui.open(b.role);
  }
  const g = ui.drops.find((d) => Math.hypot(d.x - p.x, d.z - p.z) <= 3);
  if (g) {
    msg = 'E · 拾取 ' + g.label;
    interact = () => ui.issue('take', { id: g.id });
  }
  if (!msg) interact = null;
  $('use').hidden = !msg;
  $('use').textContent = msg;
  for (const [id, n] of loot)
    if (!ui.drops.some((g) => g.id === id)) {
      n.removeFromParent();
      n.material.dispose();
      loot.delete(id);
    }
  for (const g of ui.drops)
    if (!loot.has(g.id)) {
      const n = new T.Mesh(unit, new T.MeshBasicMaterial({ color: 0xffdc65 }));
      n.position.set(g.x, ground(g.x, g.z) + 1, g.z);
      n.scale.y = 1.8;
      scene.add(n);
      loot.set(g.id, n);
    }
  let tip = frame.boss
    ? '世界首领 · 精灵遗迹'
    : C.safe(p)
      ? '地图追踪 · 悬赏自动接取 · 到公会领奖'
      : '小镇 ' + Math.ceil(Math.hypot(p.x, p.z)) + ' 米 · ' + (pack?.b.scroll || 0) + ' 张卷轴';
  if (follow) {
    const a = Math.atan2(follow.x - p.x, p.z - follow.z) + angle;
    tip =
      '↑↗→↘↓↙←↖'[(Math.round((a * 4) / pi) + 16) % 8] +
      ' ' +
      follow.name +
      ' · ' +
      Math.round(D(p, follow)) +
      ' 米';
    if (D(p, follow) < 4) follow = null;
  }
  if (clock.elapsedTime < recentLoot.until) {
    const { gold, xp, tonic } = recentLoot;
    tip = ['+' + gold + ' 金', xp && '+' + xp + ' 经验', tonic && '生命露 +' + tonic].filter(Boolean).join(' · ');
  }
  $('questline').textContent = tip;
}
function attack(id) {
  if (!me || ui.active || frame.down) return;
  if (!id && aim && D(p, aim) <= R.basicRange(me.classId)) lockedTarget = aim.id;
  ui.issue(id ? 'skill' : 'hit', { id, target: aim?.id });
}
function leap() {
  if (jump === 0) {
    vy = 7;
    MagicSounds.play('jump');
  }
}
let stickId, turn, dx, dy;
const stick = $('stick');
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId);
  stickId = e.pointerId;
  stick.onpointermove(e);
};
stick.onpointermove = (e) => {
  if (stickId !== e.pointerId) return;
  const r = stick.getBoundingClientRect(),
    x = e.clientX - r.x - r.width / 2,
    z = e.clientY - r.y - r.height / 2,
    f = Math.max(r.width * 0.33, Math.hypot(x, z));
  joystick = [x / f, z / f];
  stick.firstChild.style.transform = 'translate(' + (x / f) * 30 + 'px,' + (z / f) * 30 + 'px)';
};
stick.onlostpointercapture = () => {
  stickId = null;
  joystick = [0, 0];
  stick.firstChild.style.transform = '';
};
$('land').onpointerdown = (e) => {
  turn = e.pointerId;
  dx = e.clientX;
  dy = e.clientY;
  tapped = [dx, dy];
  $('land').setPointerCapture(turn);
};
$('land').onpointermove = (e) => {
  if (turn !== e.pointerId) return;
  angle -= (e.clientX - dx) * 0.008;
  pitch = Math.max(0.14, Math.min(1.22, pitch + (e.clientY - dy) * 0.007));
  dx = e.clientX;
  dy = e.clientY;
};
$('land').onpointerup = (e) => {
  if (!tapped || Math.hypot(tapped[0] - e.clientX, tapped[1] - e.clientY) > 8) return;
  let nearest = 48;
  for (const w of actors.values()) {
    if (!w.root.visible || D(p, w.target) > 5) continue;
    const v = w.root.position.clone();
    v.y += 1.5;
    v.project(cam);
    if (Math.hypot(((v.x + 1) * innerWidth) / 2 - e.clientX, ((1 - v.y) * innerHeight) / 2 - e.clientY) < 55) {
      ui.open('trade');
      return;
    }
  }
  for (const m of mobs.values()) {
    if (!m.node.visible || D(p, m) > 30) continue;
    const v = m.node.position.clone();
    v.y += 1.3;
    v.project(cam);
    const d = Math.hypot(((v.x + 1) * innerWidth) / 2 - e.clientX, ((1 - v.y) * innerHeight) / 2 - e.clientY);
    if (d < nearest) {
      lockedTarget = m.id;
      aim = m;
      nearest = d;
    }
  }
};
$('land').onlostpointercapture = () => {
  turn = null;
};
$('attack').onpointerdown = (e) => {
  e.target.setPointerCapture(e.pointerId);
  held = true;
  attack();
};
$('attack').onlostpointercapture = () => (held = false);
$('jump').onclick = leap;
$('run').onclick = () => {
  running = !running;
  $('run').textContent = running ? '跑步' : '步行';
};
$('heal').onclick = () => ui.issue('potion');
$('recall').onclick = () => ui.issue('recall');
$('use').onclick = () => interact?.();
for (const id of ['gear', 'trade', 'map']) $(id).onclick = () => ui.open(id);
$('chat').onclick = () => {
  const text = prompt('大陆聊天');
  if (text) ui.issue('chat', { text });
};
addEventListener('keydown', (e) => {
  if (ui.active || e.repeat) return;
  const k = e.code;
  keys.add(k);
  if (k === 'KeyE') interact?.();
  if (k === 'Space') leap();
  if (k === 'KeyR' && !e.repeat && !$('heal').disabled) ui.issue('potion');
  if (k === 'KeyM') ui.open('map');
  if (k === 'KeyB') ui.open();
  if (/^Digit[1-4]$/.test(k) && me) attack(R.skills[me.classId][Number(k.at(-1)) - 1].id);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  held = false;
  keys.clear();
  joystick = [0, 0];
});
let lastHit = 0,
  lastRoute = 0;
function animate(ms) {
  requestAnimationFrame(animate);
  if (!hero) return;
  const dt = Math.min(0.06, clock.getDelta()),
    t = clock.elapsedTime;
  let xx = joystick[0] + keys.has('KeyD') - keys.has('KeyA'),
    zz = joystick[1] + keys.has('KeyS') - keys.has('KeyW');
  const len = Math.hypot(xx, zz);
  moving = len > 0.1 && !frame.down && !ui.active;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  if (moving) {
    const step =
      (dt *
        (running ? 10 : 5) *
        R.classes[me.classId].speedMul *
        (1 + (pack?.stats.speed || 0) / 100) *
        (frame.slow ? 0.55 : 1)) /
      Math.max(len, 1);
    const x = step * (xx * c + zz * s),
      z = step * (zz * c - xx * s);
    if (C.free(p.x + x, p.z)) p.x += x;
    if (C.free(p.x, p.z + z)) p.z += z;
    p.rot = Math.atan2(x, z);
    MagicSounds.walk(step, running);
  }
  if (ms - sent > 90) {
    sent = ms;
    ui.issue('move', { ...p, moving });
  }
  if ((keys.has('KeyF') || held) && ms - lastHit > 150) {
    lastHit = ms;
    attack();
  }
  vy -= dt * 19;
  jump = Math.max(0, jump + dt * vy);
  if (!jump) vy = 0;
  const y = ground(p.x, p.z);
  hero.root.position.set(p.x, y + jump, p.z);
  hero.root.rotation.y = p.rot;
  pose(hero, t, dt, p, moving);
  let dist = mobile ? 13.2 : 14.4;
  for (let r = 1; r < dist; r += 0.45)
    if (
      !C.free(p.x + r * s * Math.cos(pitch), p.z + r * c * Math.cos(pitch)) &&
      Math.max(Math.abs(p.x), Math.abs(p.z)) > 32 &&
      r * Math.sin(pitch) < 3
    ) {
      dist = Math.max(8, r - 0.5);
      break;
    }
  cam.position.set(
    p.x + s * dist * Math.cos(pitch),
    y + 1.8 + dist * Math.sin(pitch),
    p.z + c * dist * Math.cos(pitch)
  );
  cam.lookAt(p.x, y + 1.5, p.z);
  cam.updateMatrixWorld();
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const visible = (o) => {
    sphere.center.copy(o.position);
    sphere.center.y += 1.2;
    return frustum.intersectsSphere(sphere);
  };
  cull(p, cam);
  for (const w of merchants) w.root.visible = D(w.target, p) < 33 && visible(w.root);
  for (const w of actors.values()) {
    const a = w.target;
    w.root.position.lerp(sphere.center.set(a.x, ground(a.x, a.z), a.z), dt * 11);
    w.root.rotation.y = a.rot;
    w.root.visible = D(a, p) < 42 && visible(w.root);
    if (w.root.visible) pose(w, t, dt, a, a.moving);
    else {
      if (w.regalia) dropStyle(w);
      if (w.pet) {
        w.pet.dispose();
        w.pet = null;
        w.card = '';
      }
    }
  }
  aim = null;
  for (const m of mobs.values()) {
    const d = D(m, p),
      o = m.node;
    o.position.lerp(sphere.center.set(m.x, ground(m.x, m.z), m.z), dt * 10);
    o.visible = d < 50 && visible(o) && (!C.safe(p) || d < 28);
    if (!o.visible) continue;
    o.rotation.y = Math.atan2(p.x - m.x, p.z - m.z);
    if (d < 24 || (m.rank >= 2 && d < 32)) detail(m);
    m.small.visible = d < 31 && (!m.model || d > 18);
    if (m.model) {
      m.model.visible = d <= 18;
      if (m.model.visible && m.mixer) m.mixer.update(dt);
    }
    if (d < 30 && (!aim || d < D(p, aim))) aim = m;
  }
  const keep = mobs.get(lockedTarget);
  if (keep && keep.node.visible && keep.hp && D(p, keep) <= R.basicRange(me.classId)) aim = keep;
  else lockedTarget = null;
  if (ms - lastRoute > 200) {
    lastRoute = ms;
    route();
    $('target').textContent = aim
      ? aim.title + ' ' + aim.hp + '/' + aim.max + ' · ' + Math.ceil(D(p, aim)) + 'm'
      : C.safe(p)
        ? '城内安全 · 靠近店主互动'
        : '附近没有目标';
  }
  rings();
  for (let i = effects.length - 1; i >= 0; i--) {
    const f = effects[i],
      a = (t - f.t) / 0.77;
    if (a >= 1) {
      freeLabel(f.l);
      if (f.ring) {
        f.ring.removeFromParent();
        f.ring.geometry.dispose();
        f.ring.material.dispose();
      }
      if (f.glyph) freeLabel(f.mote);
      else {
        f.mote.removeFromParent();
        f.mote.material.dispose();
      }
      effects.splice(i, 1);
      continue;
    }
    f.l.position.copy(f.at);
    f.l.position.y += 0.8 + a * 1.6;
    f.l.material.opacity = 1 - a * a;
    f.mote.position.lerpVectors(f.start, f.at, Math.min(1, a * 3));
    if (f.glyph) f.mote.material.opacity = 1 - a;
    else f.mote.scale.setScalar(f.size * (1 - a) * 0.84);
    if (f.ring) {
      f.ring.material.opacity = 1 - a;
      f.ring.scale.setScalar(0.4 + 3.6 * a);
    }
  }
  collectCoins(t);
  render.render(scene, cam);
}
function connect() {
  sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  sock.onopen = () =>
    send({
      type: 'hello',
      quizProtocol: 1,
      token: localStorage.getItem('mw_device_token_v1'),
      accountToken: localStorage.getItem('mw_account_token') || '',
    });
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'sessionReplaced') {
      ending = true;
      ui.reset();
      notice('当前角色已在其他窗口登录');
      return;
    }
    if (m.type === 'session') {
      if (m.character?.room !== 'veil') {
        ending = true;
        localStorage.removeItem('mw_veil');
        location.replace('/');
        return;
      }
      me = m.character;
      localStorage.setItem('mw_veil', '1');
      p.x = me.x;
      p.z = me.z;
      if (!hero) hero = actor(me);
      ui.issue('get');
      $('skills').replaceChildren();
      for (const s of R.skills[me.classId]) {
        const b = document.createElement('button');
        b.textContent = s.name;
        b.onclick = () => attack(s.id);
        $('skills').append(b);
      }
      notice('幻术大陆 · 打开地图可追踪店铺与区域');
      return;
    }
    if (m.type === 'veilTravel') {
      ending = true;
      localStorage.removeItem('mw_veil');
      location.replace('/');
      return;
    }
    if (ui.receive(m)) return;
    if (m.type === 'error') {
      notice(m.message);
      if (m.code === 'auth') {
        localStorage.removeItem('mw_veil');
        ending = true;
        location.replace('/');
      }
    }
    if (!hero) return;
    if (m.type === 'snapshot') crowd(m.players.filter((q) => D(q, p) < 50));
    if (m.type === 'veilFrame') {
      frame = m;
      sync(m);
    }
    if (m.type === 'veilPos') {
      p.x = m.x;
      p.z = m.z;
    }
    if (m.type === 'veilLoot') showLoot(m);
    if (m.type === 'veilFx') fx(m);
  };
  sock.onclose = () => {
    if (!ending) {
      ui.reset();
      notice('连接断开，正在重连…');
      setTimeout(connect, 1800);
    }
  };
}
connect();
requestAnimationFrame(animate);
