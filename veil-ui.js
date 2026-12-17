import { itemArt } from './item-icons.js?v=31';
import * as T from 'three';
import { performer, dress } from './wardrobe.js?v=12-quality';
import { looks } from './fashions.js?v=6';
const C = globalThis.Veil,
  R = globalThis.MagicCombat;
const names = {
  bag: '随身行囊',
  gear: '装备',
  skill: '魔法学院',
  forge: '铁匠铺',
  sell: '交易所',
  shop: '神秘商店',
  quest: '每日悬赏',
  trade: '玩家交易',
  deal: '面对面交易',
  map: '大陆地图',
  looks: '时装',
};
const fmt = (i) =>
  i.name +
  ' · ' +
  Object.entries(i.stats)
    .map(([k, n]) => C.stats[k] + ' +' + n)
    .join('  ');
export function createUI({ send, notice, world = false, onPack = () => {}, guide, oldBag }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'vpanel';
  document.body.append(dlg);
  const issue = (op, data = {}) => send({ type: 'veil', op, ...data });
  let data,
    t,
    tab = 'gear',
    near = [],
    drops = [],
    pick = '',
    filter = '',
    selected = new Set(),
    renderer,
    wizard,
    angle = 0.24;
  function close() {
    if (t) issue('cancel', { id: t.id });
    dlg.close();
  }
  dlg.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dlg.onkeydown = (e) => e.stopPropagation();
  dlg.onpointerdown = (e) => e.stopPropagation();
  const main = document.createElement('section');
  function el(parent, tag, str, cls = '') {
    const x = document.createElement(tag);
    if (str != null) x.textContent = str;
    x.className = cls;
    parent.append(x);
    return x;
  }
  function btn(parent, title, fn, cls = '') {
    const x = el(parent, 'button', title, cls);
    x.type = 'button';
    x.onclick = fn;
    return x;
  }
  function open(name = 'gear') {
    main.scrollTop = 0;
    tab = t ? 'deal' : name;
    pick = filter = '';
    selected.clear();
    if (!dlg.open) dlg.showModal();
    render();
    issue('get');
  }
  function preview(host, me) {
    if (!renderer) {
      const scene = new T.Scene(),
        cam = new T.PerspectiveCamera(31, 1, 0.1, 16);
      cam.position.set(0, 1.84, 6.25);
      cam.lookAt(0, 1.48, 0);
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(240, 240, false);
      const l = new T.DirectionalLight(0xffe4c7, 2.2);
      l.position.set(3, 5, 4);
      scene.add(new T.HemisphereLight(0xffefff, 0x9590dc, 2), l);
      wizard = performer(me.color, new T.Group(), false);
      scene.add(wizard.root);
      renderer.paint = () => {
        wizard.root.rotation.y = angle;
        renderer.render(scene, cam);
      };
      const c = renderer.domElement;
      c.onpointerdown = (e) => c.setPointerCapture(e.pointerId);
      c.onpointermove = (e) => {
        if (c.hasPointerCapture(e.pointerId)) {
          angle += e.movementX * 0.024;
          renderer.paint();
        }
      };
    }
    dress(wizard, { ...me, robeColor: me.color });
    host.append(renderer.domElement);
    renderer.paint();
  }
  function render() {
    if (!dlg.open) return;
    const top = main.scrollTop;
    dlg.replaceChildren();
    main.replaceChildren();
    const header = el(dlg, 'header');
    el(header, 'b', names[tab]);
    if (data) el(header, 'small', data.gold.toLocaleString() + ' 金  ·  ' + data.stamps + ' 印章');
    btn(header, '×', close);
    const tabs = el(dlg, 'nav');
    if (!t)
      for (const id of ['gear', 'bag', 'looks', 'trade', ...(world ? [] : ['map'])])
        btn(tabs, names[id], () => open(id), id === tab ? 'sel' : '');
    if (oldBag && !t)
      btn(tabs, '原装备 / 强化 / 收藏', () => {
        close();
        oldBag();
      });
    dlg.append(main);
    if (!data) {
      el(main, 'p', '正在读取行囊…');
      return;
    }
    const { b, stats, me, materials } = data,
      grid = () => el(main, 'div', null, 'vgrid');
    const row = () => el(main, 'div', null, 'vrow');
    const ask = (s, fn) => {
      if (confirm(s)) fn();
    };
    function tile(n, slot, i, wear = false) {
      const q = i?.q ?? (i?.tier ? i.tier - 1 : 0);
      n.classList.add('vTile');
      const art = itemArt(slot, q);
      if (i) {
        n.style.setProperty('--rarity', art.color);
        const icon = el(n, 'img');
        icon.src = art.url;
        icon.alt = '';
        const title = el(n, 'span', null, 'vName');
        for (const [j, word] of i.name.split('·').entries()) el(title, 'span', (j ? '·' : '') + word);
        el(n, 'small', i.tier ? i.tier + '阶' : C.quality[q], 'vGrade');
        if (i.lock || (!wear && b.wear[slot] === i.id)) el(n, 'small', i.lock ? '锁' : '穿', 'vMark');
        n.title = i.stats ? fmt(i) : i.name;
        n.setAttribute(
          'aria-label',
          C.slots[slot] + ' ' + i.name + ' ' + (i.tier ? i.tier + '阶' : C.quality[q])
        );
      } else {
        n.classList.add('vEmpty');
        const icon = el(n, 'img');
        icon.src = art.url;
        icon.alt = '';
        el(n, 'span', C.slots[slot], 'vName');
      }
    }
    function showItems(multi = false) {
      const g = grid();
      g.classList.add('vInventory');
      for (const i of b.gear) {
        if (filter && filter !== i.slot) continue;
        if (multi && (i.lock || b.wear[i.slot] === i.id)) continue;
        const button = btn(
          g,
          '',
          () => {
            if (multi) {
              if (selected.has(i.id)) selected.delete(i.id);
              else if (selected.size < 6) selected.add(i.id);
            } else pick = i.id;
            render();
            if (!multi) main.querySelector('.vDetails')?.scrollIntoView({ block: 'nearest' });
          },
          'q' + i.q + (pick === i.id || selected.has(i.id) ? ' sel' : '')
        );
        tile(button, i.slot, i);
        if (multi && tab === 'deal') {
          button.onclick = () => {
            if (selected.has(i.id)) selected.delete(i.id);
            else if (selected.size < 6) selected.add(i.id);
            button.classList.toggle('sel', selected.has(i.id));
          };
        }
        button.draggable = !multi;
        button.ondragstart = (e) => e.dataTransfer.setData('text/plain', i.id);
      }
      const cap = tab === 'bag' ? 48 : multi ? 0 : 6;
      if (!g.children.length)
        el(main, 'p', filter ? '这个部位还没有装备。' : '暂无可用装备 · 前往幻术大陆击败怪物可获得。');
      while (g.children.length < cap) el(g, 'div', '', 'vTile vBlank').setAttribute('aria-hidden', 'true');
    }
    function detail() {
      const i = b.gear.find((i) => i.id === pick);
      if (!i) return;
      const old = b.gear.find((x) => x.id === b.wear[i.slot]);
      el(main, 'p', C.quality[i.q] + '  ' + fmt(i) + ' · 售价 ' + i.value + ' 金', 'vDetails q' + i.q);
      if (old && old !== i) el(main, 'small', '已穿戴  ' + fmt(old));
      const r = row();
      btn(r, old === i ? '卸下' : '穿戴', () => issue('wear', { id: i.id }), 'sel');
      btn(r, i.lock ? '解锁' : '锁定', () => issue('pin', { id: i.id }));
      if (!i.lock && old !== i)
        btn(r, '丢到地上', () =>
          ask('丢弃 ' + i.name + '？队友可直接捡，30 秒后公开，3 分钟消失。', () =>
            issue('drop', { ids: [i.id] })
          )
        );
    }
    if (tab === 'gear') {
      const slots = el(main, 'div', null, 'vslots');
      for (const slot of ['neck', 'hat', 'charm', 'wand', 'preview', 'left', 'feet', 'robe', 'right']) {
        if (slot === 'preview') {
          preview(el(slots, 'div', null, 'vhero'), me);
          continue;
        }
        const i = b.gear.find((i) => b.wear[slot] === i.id) || R.gearById[me[slot + 'Id']];
        const x = btn(
          slots,
          '',
          () => {
            filter = filter === slot ? '' : slot;
            pick = filter ? i?.id : '';
            render();
          },
          (i ? 'q' + (i.q ?? i.tier - 1) : '') + (filter === slot ? ' sel' : '')
        );
        tile(x, slot, i, true);
        x.ondragover = (e) => e.preventDefault();
        x.ondrop = (e) => {
          e.preventDefault();
          const id = e.dataTransfer.getData('text/plain');
          if (b.gear.find((i) => i.id === id)?.slot === slot) issue('wear', { id });
        };
      }
      el(
        main,
        'p',
        Object.entries(stats)
          .map(([k, n]) => C.stats[k] + ' ' + n)
          .join('   ·   ')
      );
      if (world) el(main, 'small', '新饰品与技能分支仅在幻术大陆生效。10 级可前往城堡后山（−168，−111）。');
      if (['wand', 'hat', 'robe'].includes(filter)) {
        const g = grid();
        g.classList.add('vInventory');
        for (const id of data.gear) {
          const i = R.gearById[id];
          if (i?.slot === filter)
            tile(
              btn(g, '', () => issue('base', { id, slot: filter }), me[filter + 'Id'] === id ? 'sel' : ''),
              filter,
              i,
              true
            );
        }
        btn(g, '卸下', () => issue('base', { slot: filter, id: 'none' }));
      } else {
        detail();
        showItems();
      }
    } else if (tab === 'looks') {
      preview(el(main, 'div', null, 'vhero'), me);
      const g = grid();
      btn(g, '原本形象', () => issue('fashion', { id: '' }));
      for (const l of looks)
        if (data.looks.includes(l.id))
          btn(g, l.name, () => issue('fashion', { id: l.id }), me.fashionId === l.id ? 'sel' : '');
      el(main, 'p', '在奥莱魔术服饰店购买新时装。');
    } else if (tab === 'bag') {
      const head = row();
      el(head, 'b', '装备 ' + b.gear.length + ' / 48');
      if (pick)
        btn(head, '取消选择', () => {
          pick = '';
          render();
        });
      const mats = el(main, 'div', '', 'vMaterials');
      for (const [k, title] of Object.entries(materials)) {
        const cell = btn(mats, '', () => drop(k, b[k]));
        cell.disabled = !b[k];
        cell.title = '丢弃' + title;
        const icon = el(cell, 'img');
        icon.src = itemArt(k, 2).url;
        icon.alt = '';
        el(cell, 'span', title);
        el(cell, 'b', '×' + b[k]);
      }
      btn(head, '丢弃金币', () => drop('gold', data.gold));
      detail();
      showItems();
      function drop(k, max) {
        const n = Number(prompt('请输入丢弃数量，上限 ' + max, '1'));
        if (n > 0 && n <= max)
          ask('队友可直接捡，30 秒后公开，3 分钟后消失。确认丢弃？', () =>
            issue('drop', k === 'gold' ? { gold: n } : { qty: { [k]: n } })
          );
      }
    } else if (tab === 'skill') {
      el(
        main,
        'p',
        '每项可升三阶，最高阶消耗 3 张残页。切换方向保留等级，需 5000 金和 3 枚印章。现有残页 ' +
          b.rune +
          ' 张。'
      );
      for (const s of R.skills[me.classId]) {
        const old = b.skills[s.id],
          lv = old?.lv || 0;
        el(main, 'b', s.name + '  ' + lv + ' / 3');
        el(main, 'p', s.tip);
        C.paths[s.id].forEach((path, i) => {
          const swap = old && old.path !== i,
            cost = C.prices[swap ? 3 : lv];
          const suffix = swap ? '重修' : lv === 3 ? '已满' : cost[0] + ' 金 + ' + cost[1] + ' 印';
          btn(
            main,
            path + ' · ' + suffix,
            () =>
              ask(path + '，确认花费 ' + cost.join(' 金 + ') + ' 印章？', () =>
                issue('upgrade', { id: s.id, path: i, lv, old: old?.path ?? -1 })
              ),
            old?.path === i ? 'sel' : ''
          ).disabled = lv === 3 && !swap;
        });
        el(main, 'hr');
      }
    } else if (tab === 'shop') {
      for (const [id, name, n] of [
        ['archmage', '幻术宗师 · 称号', 60],
        ['aurora', '暮光星环 · 光环', 40],
      ]) {
        const owned = data.cosmetics.includes(id);
        btn(row(), name + (owned ? ' · 穿戴 / 卸下' : ' · ' + n + ' 枚印章'), () => {
          const act = () => issue('style', { id });
          if (owned) act();
          else ask('兑换并穿戴 ' + name + '？', act);
        });
      }
      for (const [id, price] of [
        ['scroll', '300 金'],
        ['tonic', '120 金'],
        ['rune', '1500 金 + 5 印章'],
      ])
        btn(row(), materials[id] + ' · ' + price + '  持有 ' + b[id], () => issue('buy', { id }));
    } else if (tab === 'quest') {
      el(main, 'p', '每天北京时间零点刷新 · 首次探索 5 枚印章和 3 张卷轴已发放');
      ['击败野怪', '挑战精英及领主', '击败区域或世界领主'].forEach((s, n) => {
        const r = row();
        el(r, 'b', s + ' ' + Math.min(b.done[n], b.goals[n]) + '/' + b.goals[n]);
        btn(r, b.claimed.includes(n) ? '已领取' : '领取 ' + (n + 1) + ' 印 + ' + (n + 1) * 1000 + ' 金', () =>
          issue('claim', { n })
        ).disabled = b.claimed.includes(n) || b.done[n] < b.goals[n];
      });
    } else if (tab === 'sell' || tab === 'forge') {
      const forge = tab === 'forge';
      if (forge) {
        el(main, 'b', '锻造 · 结晶 ' + b.gem);
        for (const q of [2, 3, 4]) {
          const r = row();
          el(
            r,
            'small',
            C.quality[q] +
              ' · ' +
              (q - 1) * 5000 +
              ' 金 + ' +
              (q - 1) * 10 +
              ' 印 + ' +
              (q - 1) * 10 +
              ' 结晶'
          );
          for (const slot of ['feet', 'neck', 'left', 'right', 'charm'])
            btn(r, C.slots[slot], () =>
              ask('制作 ' + C.quality[q] + C.slots[slot] + '？', () => issue('craft', { q, slot }))
            );
        }
      } else
        for (const k in materials)
          if (b[k])
            btn(
              main,
              '卖 1 ' +
                materials[k] +
                ' (' +
                b[k] +
                ') · ' +
                { scroll: 60, tonic: 30, gem: 50, rune: 300 }[k] +
                ' 金',
              () => issue('sellMat', { id: k })
            );
      el(main, 'p', '选择最多六件未锁定、未穿戴的装备。');
      showItems(true);
      const ids = [...selected],
        items = b.gear.filter((i) => selected.has(i.id));
      for (const i of items) el(main, 'small', fmt(i));
      const action = forge
        ? '分解得 ' + items.reduce((a, i) => a + i.q + 1, 0) + ' 结晶'
        : '卖出得 ' + items.reduce((a, i) => a + i.value, 0) + ' 金';
      btn(
        row(),
        action,
        () =>
          ask('确认' + action + '？', () => {
            selected.clear();
            issue(forge ? 'salvage' : 'sell', { ids });
          }),
        'sel'
      ).disabled = !ids.length;
      if (forge && ids.length === 1)
        btn(main, '重铸随机属性 · 2000 金 + 5 印', () =>
          ask('覆盖随机属性？', () => issue('reroll', { ids }))
        );
    } else if (tab === 'trade') {
      el(main, 'p', '双方相距 5 米内，脱战 5 秒后可交易。');
      for (const q of near) btn(row(), '邀请 ' + q.name, () => issue('invite', { to: q.id }));
      btn(main, '刷新附近玩家', () => issue('get'));
      loot(main);
    } else if (tab === 'deal' && t) {
      const act = (op, extra) => issue(op, { id: t.id, rev: t.rev, ...extra });
      el(main, 'b', '与 ' + t.who + ' 交易');
      if (t.inviting) {
        if (t.you) btn(main, '接受邀请', () => act('accept'), 'sel');
        else el(main, 'p', '等待对方接受…');
      } else {
        for (const i of [1 - t.you, t.you]) {
          const o = t.offers[i];
          el(
            main,
            'p',
            (i === t.you ? '你' : t.who) +
              ' 提供 ' +
              o.gold +
              ' 金币 ' +
              (t.confirmed[i] ? '✓ 已确认' : t.locked[i] ? '已锁定' : '可修改')
          );
          for (const k in o.qty) el(main, 'small', materials[k] + ' × ' + o.qty[k]);
          for (const l of o.items) el(main, 'small', fmt(l), 'q' + l.q);
        }
        const controls = row();
        if (!t.locked[t.you]) btn(controls, '锁定当前报价', () => act('lock'), 'sel');
        if (t.locked.every(Boolean) && !t.confirmed[t.you])
          btn(controls, '确认成交', () => act('confirm'), 'sel');
        const inputs = {},
          o = t.offers[t.you];
        selected = new Set(o.ids);
        for (const k of ['gold', ...Object.keys(materials)]) {
          const max = k === 'gold' ? data.gold : b[k];
          if (!max) continue;
          const r = row();
          el(r, 'small', (materials[k] || '金币') + ' / ' + max);
          const i = (inputs[k] = el(r, 'input'));
          i.type = 'number';
          i.min = 0;
          i.max = max;
          i.value = k === 'gold' ? o.gold : o.qty[k] || 0;
          i.oninput = () => {
            controls.hidden = true;
          };
        }
        showItems(true);
        main.querySelector('.vgrid').addEventListener('click', () => (controls.hidden = true));
        btn(main, '提交报价 · 双方重新锁定', () => {
          const qty = {};
          for (const k in materials) qty[k] = Number(inputs[k]?.value || 0);
          act('offer', { gold: Number(inputs.gold?.value || 0), ids: [...selected], qty });
        });
      }
      btn(main, '取消交易', close);
    } else if (tab === 'map') {
      el(main, 'p', '选择地点追踪方向 · ★ 越多越危险');
      for (const z of C.zones)
        btn(row(), z.name + '  ' + ('★'.repeat(z.id) || '安全区'), () => {
          guide(z);
          close();
        });
      for (const h of C.houses.filter((h) => h.role))
        btn(main, h.name, () => {
          guide({ name: h.name, x: h.nx, z: h.nz });
          close();
        });
    }
    if (tab === 'bag') loot(main);
    el(main, 'div', '', 'vnotice');
    main.scrollTop = top;
  }
  function loot(host) {
    el(host, 'p', '地面物品 · 战利品 2 米，包裹 3 米');
    for (const g of drops)
      btn(host, g.label + ' · ' + g.d + ' 米' + (g.locked ? ' 保护中' : ''), () =>
        issue('take', { id: g.id })
      ).disabled = g.locked;
  }
  function receive(m) {
    if (m.type === 'veilPack') {
      data = m;
      onPack(m);
      if (!t) render();
    } else if (m.type === 'veilNote') {
      const n = dlg.querySelector('.vnotice');
      if (n) n.textContent = m.text;
      notice(m.text);
    } else if (m.type === 'veilNear') {
      near = m.near;
      drops = m.drops;
      if (['trade', 'bag'].includes(tab)) render();
    } else if (m.type === 'veilDeal') {
      if (m.ended) {
        t = null;
        dlg.close();
        notice(m.text);
      } else {
        t = m;
        tab = 'deal';
        if (!dlg.open) dlg.showModal();
        render();
      }
    } else return false;
    return true;
  }
  return {
    open,
    receive,
    issue,
    reset() {
      t = null;
      dlg.close();
    },
    get active() {
      return dlg.open;
    },
    get drops() {
      return drops;
    },
  };
}
