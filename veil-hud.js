import { magicIcon, classIcons } from './world-icons.js';
import { createSquad } from './team-ui.js';
const $ = (id) => document.getElementById(id),
  R = MagicCombat;
const text = (id, value) => {
  const n = $(id);
  if (n.textContent !== String(value)) n.textContent = value;
};
function el(parent, tag, label, action) {
  const n = document.createElement(tag);
  n.textContent = label;
  if (action) n.onclick = action;
  parent.append(n);
  return n;
}
export function createHUD({ ui, send, notice, interrupt, attack, leap, hold, run, zoom }) {
  const squad = createSquad({ send, notice, interrupt });
  const panel = $('landPanel'),
    body = panel.querySelector('section'),
    settings = $('landSettings');
  let pack,
    board,
    pets,
    active = '',
    controls = [],
    potionCount = 0;
  function open(title) {
    interrupt();
    active = title;
    panel.querySelector('header b').textContent = title;
    body.replaceChildren();
    if (!panel.open) panel.showModal();
  }
  $('closeLand').onclick = () => panel.close();
  $('closeSettings').onclick = () => settings.close();
  $('btnBag').onclick = () => ui.open();
  $('trade').onclick = () => ui.open('trade');
  $('btnQuestLog').onclick = () => ui.open('quest');
  $('map').onclick = () => {
    settings.close();
    ui.open('map');
  };
  $('minimap').title = '打开大陆地图';
  $('minimap').onclick = () => ui.open('map');
  $('recall').onclick = () => {
    settings.close();
    ui.issue('recall');
  };
  $('menuButton').onclick = () => {
    interrupt();
    settings.showModal();
  };
  $('zoomIn').onclick = () => zoom(-1.8);
  $('zoomOut').onclick = () => zoom(1.8);
  $('runToggle').onclick = () => {
    const enabled = run(),
      n = $('runToggle');
    n.setAttribute('aria-pressed', String(enabled));
    n.querySelector('span').textContent = enabled ? '跑步' : '走路';
    n.title = enabled ? '切换到走路' : '切换到跑步';
  };
  function collapse(value) {
    $('questTracker').hidden = value;
    $('questMini').hidden = !value;
  }
  collapse(false);
  $('collapseQuest').onclick = () => collapse(true);
  $('questMini').onclick = () => collapse(false);
  $('qHead').onclick = () => ui.open('map');
  text('questMini', '幻术大陆');
  $('btnChat').onclick = () => {
    open('大陆聊天');
    const form = el(body, 'form', '');
    form.className = 'vrow';
    const entry = el(form, 'input', '');
    entry.maxLength = 72;
    entry.placeholder = '发给同地图的玩家';
    el(form, 'button', '发送');
    form.onsubmit = (e) => {
      e.preventDefault();
      if (entry.value.trim()) ui.issue('chat', { text: entry.value });
      panel.close();
    };
    entry.focus();
  };
  function rankings() {
    if (!panel.open || active !== '排行榜' || !board) return;
    body.replaceChildren();
    el(body, 'b', '金币榜 · 我的排名 ' + board.me.goldRank);
    board.gold.forEach((q, i) => el(body, 'p', i + 1 + '  ' + q.name + ' · ' + q.gold + ' 金'));
    el(body, 'b', '在线时间 · 我的排名 ' + board.me.timeRank);
    board.time.forEach((q, i) =>
      el(body, 'p', i + 1 + '  ' + q.name + ' · ' + Math.floor(q.seconds / 60) + ' 分钟')
    );
  }
  $('btnBoards').onclick = () => {
    open('排行榜');
    rankings();
    send({ type: 'leaderboard' });
  };
  function petPanel() {
    if (!panel.open || active !== '牌灵馆' || !pets) return;
    body.replaceChildren();
    const act = (action, extra = {}) =>
      send({
        type: 'petAction',
        action,
        ...extra,
        expectedRevision: pets.revision,
        requestId: Date.now() + '-' + Math.random(),
      });
    el(body, 'p', '牌盒 ' + pets.boxes + ' · 星糖 ' + pets.food + ' · 碎片 ' + pets.shards);
    el(body, 'button', '开牌盒', () => act('open')).disabled = !pets.boxes;
    el(body, 'button', '兑换牌灵', () => act('redeem')).disabled = pets.shards < 12;
    el(body, 'p', '战斗模式');
    for (const [mode, name] of Object.entries({ active: '主动', passive: '被动', follow: '跟随' })) {
      el(body, 'button', name, () => act('mode', { mode, vsPlayers: !!pets.vsPlayers })).classList.toggle(
        'sel',
        pets.mode === mode
      );
    }
    for (const [cardId, o] of Object.entries(pets.pets || {})) {
      if (!o.n) continue;
      const r = el(body, 'div', '');
      r.className = 'vrow';
      el(r, 'b', ({ S: '♠', H: '♥', C: '♣', D: '♦' }[cardId[0]] || '') + cardId.slice(1) + ' ×' + o.n);
      for (const [a, name] of Object.entries({
        equip: pets.active === cardId ? '收回' : '出战',
        pat: '摸摸',
        feed: '喂养',
        bath: '洗澡',
      }))
        el(r, 'button', name, () => act(a, { cardId }));
    }
  }
  $('btnPets').onclick = () => {
    open('牌灵馆');
    petPanel();
    send({ type: 'getPets' });
  };
  for (const id of ['btnCast', 'abBasic']) {
    const n = $(id);
    n.onpointerdown = (e) => {
      n.setPointerCapture(e.pointerId);
      hold(true);
      attack();
    };
    n.onlostpointercapture = () => hold(false);
    n.onclick = (e) => {
      if (!e.detail) attack();
    };
  }
  $('abJump').onclick = $('btnJump').onclick = leap;
  $('abPotion').onclick = $('btnPotion').onclick = () => ui.issue('potion');
  function setup(me) {
    controls = [];
    for (const id of ['classBtns', 'abClassSkills']) {
      const mobile = id === 'classBtns',
        host = $(id);
      host.replaceChildren();
      R.skills[me.classId].forEach((s, i) => {
        const n = el(host, 'button', '', () => attack(s.id));
        if (!mobile) n.className = 'actionBtn classSkillBtn desktopOnly';
        const title = el(n, 'span', s.name);
        title.className = 'spLabel';
        if (!mobile) el(n, 'em', i + 1);
        controls.push({ n, title, i, s });
      });
    }
    $('classGlyph').innerHTML = magicIcon(classIcons[me.classId]);
    send({ type: 'squad', op: 'list' });
  }
  function update(m) {
    pack = m;
    const { me, b, stats } = m;
    const lv = me.level,
      base = R.XP_FOR_LEVEL[lv],
      need = R.XP_FOR_LEVEL[lv + 1] - base;
    const xp = need ? me.xp - base + ' / ' + need + ' 经验' : '满级';
    text('hudName', 'Lv.' + lv + ' ' + me.name);
    $('xpBar').style.width = (need ? (100 * (me.xp - base)) / need : 100) + '%';
    $('xpBarWrap').title = xp;
    $('goldText').innerHTML = magicIcon('coin') + me.gold;
    $('killText').innerHTML = magicIcon('kills') + me.kills;
    potionCount = me.potions + b.tonic;
    $('btnPotion').hidden = !potionCount;
    text(
      'charStats',
      me.name +
        ' · ' +
        R.classes[me.classId].name +
        ' · Lv.' +
        lv +
        ' · ' +
        xp +
        ' · 攻击 ' +
        stats.atk +
        ' · 护甲 ' +
        stats.def +
        ' · 卷轴 ' +
        b.scroll
    );
    const k = b.goals.findIndex((v, i) => !b.claimed.includes(i));
    text(
      'questTitle',
      k < 0
        ? '今日悬赏已完成'
        : ['击败野怪', '挑战精英', '挑战领主'][k] +
            ' · ' +
            Math.min(b.done[k], b.goals[k]) +
            '/' +
            b.goals[k] +
            (b.done[k] >= b.goals[k] ? ' · 到公会领奖' : '')
    );
    text('questRoom', xp + ' · ' + m.stamps + ' 印章');
  }
  function frame(f, me) {
    $('hpBar').style.width = (100 * f.hp) / f.max + '%';
    text('hpText', f.down ? '复活中' : f.hp + '/' + f.max);
    const left = Math.max(0, (f.potionUntil || 0) - f.t);
    for (const n of [$('btnPotion'), $('abPotion')]) {
      n.disabled = !!left || f.down;
      n.style.setProperty('--cd', left / R.POTION_MS);
    }
    const sec = left ? Math.ceil(left / 1000) + '秒' : '';
    if ($('btnPotion').dataset.last !== sec + potionCount) {
      $('btnPotion').innerHTML = magicIcon('potion') + (sec || potionCount);
      $('btnPotion').dataset.last = sec + potionCount;
      $('abPotion').querySelector('span').textContent = sec || '药水';
    }
    for (const { s, n, title, i } of controls) {
      const remain = Math.max(0, f.cd[i + 1] - f.t);
      n.style.setProperty('--cd', Math.min(1, remain / s.cd));
      const fore = s.id === 'foretell' && f.fore;
      n.classList.toggle('foretold', !!fore);
      title.textContent = fore ? '必闪' : remain ? Math.ceil(remain / 100) / 10 + '秒' : s.name;
    }
    const rest = Math.max(0, f.cd[0] - f.t),
      caption = rest ? (Math.ceil(rest / 100) / 10).toFixed(1) : R.basicName(me.classId);
    text('btnCast', caption);
    $('abBasic').querySelector('span').textContent = caption;
    for (const id of ['btnCast', 'abBasic'])
      $(id).style.setProperty('--cd', Math.min(1, rest / R.attackMs(R.classes[me.classId])));
  }
  const ctx = $('minimap').getContext('2d');
  function route({ aim, place, tip, msg, p, mobs, actors, angle }) {
    text('qHead', place);
    text('questDesc', tip);
    $('interactPrompt').hidden = !msg;
    text('interactTitle', msg.replace(/^E · /, ''));
    text('interactIcon', msg.includes('拾取') ? '◆' : '✦');
    text('interactSub', '点击互动或按 E');
    $('targetFrame').hidden = !aim;
    if (aim) {
      text('tfRank', ['普通', '精英', '领主', '首领'][aim.rank]);
      text('tfName', aim.title);
      text('tfHpText', aim.hp + '/' + aim.max);
      $('tfHpBar').style.width = (100 * aim.hp) / aim.max + '%';
      text('tfStatus', Math.ceil(R.range(p, aim)) + ' 米' + (aim.cast ? ' · 注意躲避' : ''));
    }
    ctx.fillStyle = Veil.safe(p) ? '#24483b' : '#283b4d';
    ctx.fillRect(0, 0, 264, 264);
    const dot = (q, color, size, name) => {
      const x = 132 + (q.x - p.x) * 2.45,
        y = 132 + (q.z - p.z) * 2.45;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
      if (name) {
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(name, x, y - 8);
      }
    };
    for (const h of Veil.houses)
      dot(h, h.role ? '#ffdb82' : '#70978a', h.role ? 6 : 4, h.role ? h.name.slice(0, 2) : '');
    for (const m of mobs.values()) dot(m, m.rank ? '#ff9f4a' : '#fc6767', m.rank ? 6 : 3);
    for (const [id, a] of actors) dot(a.target, squad.member(id) ? '#73ffe0' : '#9fb9ff', 5);
    ctx.save();
    ctx.translate(132, 132);
    ctx.rotate(-angle);
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.fillText('N', 132, 19);
  }
  function receive(m) {
    if (squad.receive(m)) return true;
    if (m.type === 'leaderboard') {
      board = m;
      rankings();
      return true;
    }
    if (['petsResult', 'petsState'].includes(m.type)) {
      pets = m.state;
      petPanel();
      if (m.message && panel.open) el(body, 'p', m.message);
      if (m.type === 'petsResult') ui.issue('get');
      return true;
    }
    return false;
  }
  return {
    setup,
    update,
    frame,
    route,
    receive,
    reset() {
      panel.close();
      settings.close();
      squad.reset();
    },
  };
}
