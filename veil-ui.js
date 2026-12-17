import { itemArt } from './item-icons.js?v=31';
import * as T from 'three';
import { performer, dress } from './wardrobe.js?v=12-quality';
import { styleActor, dropStyle } from './regalia.js?v=22';
import { looks } from './fashions.js?v=6';
const C = globalThis.Veil,
  R = globalThis.MagicCombat;
const names = {
  bag: '背包',
  gear: '装备',
  skill: '魔法学院',
  forge: '铁匠铺',
  sell: '交易所',
  shop: '神秘商店',
  quest: '每日悬赏',
  trade: '交易',
  deal: '面对面交易',
  map: '大陆地图',
  looks: '外观',
  enhance: '强化',
};
const fmt = (i) =>
  i.name +
  ' · ' +
  Object.entries(i.stats)
    .map(([k, n]) => C.stats[k].replace('%', '') + ' +' + n + (C.stats[k].includes('%') ? '%' : ''))
    .join('  ');
export function createUI({ send, notice, world = false, onPack = () => {}, guide, islandBag }) {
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
  let section = 'items',
    category = 'fashion',
    scope = 0,
    fitting = {},
    rankSlot = 'wand',
    frame = 0;
  const stopPreview = () => {
    cancelAnimationFrame(frame);
    dropStyle(wizard);
  };
  dlg.addEventListener('close', () => {
    if (!dlg.open) {
      stopPreview();
      fitting = {};
    }
  });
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
  // Keep the question outside the panel that network updates repaint.
  const question = el(document.body, 'dialog', null, 'vpanel vQuestion');
  question.setAttribute('aria-labelledby', 'vQuestionTitle');
  question.onkeydown = (e) => e.stopPropagation();
  question.onpointerdown = (e) => e.stopPropagation();
  const dismiss = () => {
    if (question.open) question.close();
    question.replaceChildren();
  };
  question.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  dlg.addEventListener('close', dismiss);
  function ask(message, accept, quantity) {
    if (question.open || !dlg.open) return;
    const title = el(question, 'header');
    el(title, 'b', quantity ? '丢弃物品' : '确认操作').id = 'vQuestionTitle';
    btn(title, '×', dismiss).setAttribute('aria-label', '关闭确认');
    const form = el(question, 'form');
    el(form, 'p', message);
    let input;
    if (quantity) {
      const label = el(form, 'label', '丢弃' + quantity.name + '的数量（最多 ' + quantity.max + '）');
      input = el(label, 'input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.value = '1';
      input.maxLength = 16;
    }
    const error = el(form, 'small');
    error.setAttribute('role', 'alert');
    if (input)
      input.oninput = () => {
        error.textContent = '';
      };
    const actions = el(form, 'div', '', 'vrow');
    const cancel = btn(actions, '取消', dismiss);
    const ok = el(actions, 'button', quantity ? '确认丢弃' : '确认', 'sel');
    ok.type = 'submit';
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!question.open || !dlg.open || ok.disabled) return;
      let n;
      if (input) {
        n = Number(input.value);
        if (!/^[0-9]+$/.test(input.value) || !Number.isSafeInteger(n) || n < 1 || n > quantity.max) {
          error.textContent = '请输入 1 到 ' + quantity.max + ' 之间的整数';
          return;
        }
      }
      ok.disabled = true;
      dismiss();
      accept(n);
    };
    question.showModal();
    if (input) {
      input.focus();
      input.select();
    } else cancel.focus();
  }
  const journal = world ? null : document.getElementById('questLog');
  let page = 0;
  const questNames = ['击败野怪', '挑战精英', '讨伐领主'];
  if (journal) {
    journal.querySelector('header b').textContent = '幻术大陆 · 任务簿';
    journal.querySelector('#closeQuestLog').onclick = () => journal.close();
    journal.querySelector('.questTabs').replaceChildren();
    questNames.forEach((name, i) =>
      btn(journal.querySelector('.questTabs'), name, () => {
        page = i;
        drawQuest();
      })
    );
  }
  function drawQuest() {
    if (!journal?.open || !data) return;
    const { b, me } = data,
      n = page,
      claimed = b.claimed.includes(n),
      goal = b.goals[n],
      done = Math.min(b.done[n], goal);
    const guild = C.houses.find((h) => h.role === 'quest');
    journal.querySelector('#journalStats').textContent = '每日悬赏 · 已领取 ' + b.claimed.length + '/3';
    journal
      .querySelectorAll('.questTabs button')
      .forEach((btn, i) => btn.classList.toggle('active', i === n));
    const pane = journal.querySelector('#questLogBody');
    pane.replaceChildren();
    const h = el(pane, 'div', null, 'qSectionHead');
    el(h, 'b', questNames[n]);
    el(h, 'span', claimed ? '已领取' : done >= goal ? '可领取' : '进行中');
    const bar = el(pane, 'div', null, 'mwProgress');
    const progress = el(bar, 'progress');
    progress.max = goal;
    progress.value = done;
    el(bar, 'span', done + ' / ' + goal);
    el(
      pane,
      'p',
      ['击败任意野怪', '击败精英或领主', '击败区域或世界领主'][n] +
        '，回冒险者公会领取奖励。每天北京时间零点刷新。',
      'qHint'
    );
    el(pane, 'p', '奖励 · ' + (n + 1) + ' 印章 · ' + (n + 1) + ' 结晶 · ' + (n + 1) * 1000 + ' 金币');
    if (claimed) return;
    if (Math.hypot(me.x - guild.nx, me.z - guild.nz) > 5) {
      btn(pane, '指引到冒险者公会', () => {
        guide({ name: guild.name, x: guild.nx, z: guild.nz });
        journal.close();
      });
    } else btn(pane, '领取奖励', () => issue('claim', { n })).disabled = done < goal;
  }
  function open(name = 'gear', focus) {
    if (name === 'quest' && journal && !t) {
      page = Math.max(0, data?.b.goals.findIndex((_, i) => !data.b.claimed.includes(i)) ?? 0);
      journal.showModal();
      drawQuest();
      issue('get');
      return;
    }
    if (!dlg.open) fitting = {};
    if (name === 'looks') {
      category = focus || 'fashion';
      scope = 0;
    }
    if (name === 'enhance') rankSlot = focus || 'wand';
    if (name === 'bag') section = 'items';
    main.scrollTop = 0;
    const note = main.querySelector('.vnotice');
    if (note) note.textContent = '';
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
      cam.position.set(0, 3.55, 8.1);
      cam.lookAt(0, 1.78, 0);
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(400, 400, false);
      const l = new T.DirectionalLight(0xffe4c7, 2.2);
      l.position.set(3, 5, 4);
      scene.add(new T.HemisphereLight(0xffefff, 0x9590dc, 2), l);
      wizard = performer(me.color, new T.Group(), false);
      scene.add(wizard.root);
      renderer.paint = () => {
        wizard.root.rotation.y = angle;
        styleActor(wizard, scene, performance.now() / 1000, 1, true, false, true);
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
    wizard.glory = { ...me.glory };
    wizard.effectKey = R.effectFor(me.classId, me.wandId);
    dress(wizard, { ...me, robeColor: me.color });
    host.append(renderer.domElement);
    renderer.paint();
    let last = performance.now();
    function tick(tickTime) {
      if (!dlg.open || !host.isConnected) return;
      if (tickTime - last >= 50) {
        (wizard.fashion || wizard.bunny)?.tick(
          Math.min(0.1, (tickTime - last) / 1000),
          false,
          false,
          false,
          false
        );
        renderer.paint();
        last = tickTime;
      }
      frame = requestAnimationFrame(tick);
    }
    if (tab === 'looks' || tab === 'enhance') frame = requestAnimationFrame(tick);
  }
  function render() {
    if (!dlg.open) return;
    cancelAnimationFrame(frame);
    const top = main.scrollTop;
    const status = dlg.querySelector('.vnotice')?.textContent || '';
    if (tab !== 'gear' && tab !== 'looks' && tab !== 'enhance') dropStyle(wizard);
    dlg.replaceChildren();
    main.replaceChildren();
    const header = el(dlg, 'header');
    el(header, 'b', names[tab]);
    if (data) el(header, 'small', data.gold.toLocaleString() + ' 金  ·  ' + data.stamps + ' 印章');
    btn(header, '×', close);
    const tabs = el(dlg, 'nav');
    if (!t)
      for (const id of ['gear', 'bag', 'looks', 'enhance', 'trade'])
        btn(tabs, names[id], () => open(id), id === tab ? 'sel' : '');
    else tabs.remove();
    dlg.append(main);
    if (!data) {
      el(main, 'p', '正在读取行囊…');
      return;
    }
    const { b, stats, me, materials } = data,
      grid = () => el(main, 'div', null, 'vgrid');
    const row = () => el(main, 'div', null, 'vrow');
    const inside = ['hall', 'theater'].includes(me.room);
    const current = (slot) =>
      b.gear.find((i) => i.slot === slot && i.id === b.wear[slot]) || R.gearById[me[slot + 'Id']];
    const rank = (slot) => (slot === 'wand' ? me.glory.plus : b.enhance?.[slot] || 0);
    const at = (role) => C.houses.find((h) => h.role === role);
    const nearby = (role) => !world && Math.hypot(at(role).nx - me.x, at(role).nz - me.z) <= 5;
    const navigate = (r, role) => {
      const h = at(role);
      btn(r, '前往' + h.name, () => {
        guide({ name: h.name, x: h.nx, z: h.nz });
        close();
      });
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
        if (wear && current(slot)?.id === i.id && rank(slot)) el(n, 'strong', '+' + rank(slot), 'vPlus');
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
    if (inside && tab === 'trade') {
      el(main, 'p', '请回到室外再发起交易。');
    } else if (tab === 'gear') {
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
      const sheet = el(main, 'div', '', 'vStatSheet');
      for (const [k, n] of Object.entries(stats)) {
        const cell = el(sheet, 'span', C.stats[k].replace('%', ''));
        el(cell, 'b', n + (C.stats[k].includes('%') ? '%' : ''));
      }
      if (world) el(main, 'small', '新饰品与技能分支仅在幻术大陆生效。10 级可前往城堡后山（−168，−111）。');
      if (filter) {
        const r = row();
        el(r, 'b', C.slots[filter] + ' +' + rank(filter));
        btn(r, '查看强化', () => open('enhance', filter));
      }
      if (['wand', 'hat', 'robe'].includes(filter)) {
        const active = current(filter);
        const stat = C.upgrades[filter][0];
        const bonus = (i) => i?.[stat] || 0;
        el(
          main,
          'small',
          '已装备 ' + (active?.name || '无') + ' · ' + C.stats[stat] + ' +' + bonus(active) + '（基础）'
        );
        const g = grid();
        g.classList.add('vInventory');
        for (const id of data.gear) {
          const i = R.gearById[id];
          if (i?.slot === filter) {
            tile(
              btn(g, '', () => issue('base', { id, slot: filter }), me[filter + 'Id'] === id ? 'sel' : ''),
              filter,
              i,
              true
            );
            const delta = bonus(i) - bonus(active);
            el(
              g.lastChild,
              'small',
              active === i ? '已穿戴' : C.stats[stat] + (delta >= 0 ? '+' : '') + delta,
              'vCompare'
            );
          }
        }
        btn(g, '卸下', () => issue('base', { slot: filter, id: 'none' }));
      } else {
        detail();
        showItems();
      }
    } else if (tab === 'looks' && data.catalog) {
      const cat = data.catalog,
        labels = { fashion: '时装', title: '称号', ring: '光环', trail: '拖尾' };
      const list =
        category === 'fashion'
          ? cat.fashions.map((f) => ({
              ...f,
              name: looks.find((l) => l.id === f.id)?.name || f.id,
              gold: f.price,
            }))
          : cat.items
              .filter((i) => i.slot === category)
              .map((i) => ({ ...i, owned: cat.owned.includes(i.id) }));
      const currentId = category === 'fashion' ? me.fashionId : me.glory[category];
      const options = list.filter((i) => !scope || i.owned === (scope === 1));
      const choice = options.find((i) => i.id === (fitting[category] ?? currentId));
      const bar = el(main, 'div', '', 'vSwitch');
      for (const [key, name] of Object.entries(labels))
        btn(
          bar,
          name,
          () => {
            category = key;
            scope = 0;
            render();
          },
          category === key ? 'sel' : ''
        );
      const stage = el(main, 'div', '', 'vStage');
      const { fashion, ...extras } = fitting;
      preview(el(stage, 'div', '', 'vhero'), {
        ...me,
        fashionId: fashion ?? me.fashionId,
        glory: { ...me.glory, ...extras },
      });
      const desc = el(stage, 'div', '', 'vSummary');
      const trying = Object.keys(fitting).filter(
        (k) => fitting[k] !== (k === 'fashion' ? me.fashionId : me.glory[k])
      );
      if (trying.length) el(desc, 'small', '试穿中 · ' + trying.map((k) => labels[k]).join(' / '));
      const clear = () => {
        delete fitting[category];
        if (category === 'fashion') issue('fashion', { id: '' });
        else issue('appearance', { action: 'clear', slot: category });
      };
      if (choice) {
        const i = choice,
          id = i.id,
          special = { archmage: 60, aurora: 40 }[id],
          fashionItem = category === 'fashion';
        el(desc, 'b', i.name);
        const cost = [
          i.gold && i.gold.toLocaleString() + ' 金',
          (special || i.stamps) && (special || i.stamps) + ' 印章',
        ]
          .filter(Boolean)
          .join(' + ');
        if (i.owned) {
          el(desc, 'small', id === currentId ? '已穿戴' : '已拥有');
          if (id === currentId) btn(desc, '卸下', clear);
          else
            btn(
              desc,
              '穿戴',
              () => (fashionItem ? issue('fashion', { id }) : issue('appearance', { action: 'wear', id })),
              'sel'
            );
        } else {
          if (cost) el(desc, 'strong', cost);
          const req = i.requirements || [],
            suit = { H: '♥', D: '♦', S: '♠', C: '♣' };
          if (req.length)
            el(desc, 'small', '牌灵 ' + req.map((r) => suit[r.suit] + r.count + '/' + r.total).join(' '));
          if (special) {
            if (world) el(desc, 'small', '幻术大陆 · 神秘商店');
            else if (!nearby('shop')) navigate(desc, 'shop');
            else
              btn(
                desc,
                '兑换并穿戴',
                () =>
                  ask('花费 ' + cost + ' 兑换并穿戴「' + i.name + '」？', () =>
                    issue('style', { id, buy: true })
                  ),
                'sel'
              );
          } else if (i.gold) {
            if (req.some((r) => r.count < r.total)) el(desc, 'small', '集齐以上牌灵后可购买');
            else if (world && (cat.cloth || (!fashionItem && cat.altar)))
              btn(
                desc,
                fashionItem ? '购买' : '兑换并穿戴',
                () =>
                  ask('花费 ' + cost + ' 购入「' + i.name + '」？', () =>
                    fashionItem ? issue('buyFashion', { id }) : issue('appearance', { action: 'buy', id })
                  ),
                'sel'
              );
            else el(desc, 'small', fashionItem ? '主岛 · 奥莱魔术服饰店' : '主岛 · 魔术服饰店或英灵祭坛');
          } else el(desc, 'small', i.rule);
        }
      } else el(desc, 'b', options.length ? '点选下方试穿' : '暂无此类外观');
      if (currentId && currentId !== choice?.id) btn(desc, '卸下当前' + labels[category], clear);
      btn(desc, '还原试穿', () => {
        fitting = {};
        scope = 0;
        render();
      });
      const f = el(main, 'div', '', 'vSwitch vScope');
      ['全部', '已拥有', '未解锁'].forEach((name, n) =>
        btn(
          f,
          name,
          () => {
            scope = n;
            render();
          },
          scope === n ? 'sel' : ''
        )
      );
      const g = el(main, 'div', '', 'vLookGrid');
      for (const i of options) {
        const x = btn(
          g,
          i.name,
          () => {
            fitting[category] = i.id;
            render();
            main.scrollTop = 0;
          },
          i === choice ? 'sel' : ''
        );
        x.dataset.look = i.id;
        el(
          x,
          'small',
          i.id === currentId
            ? '穿戴中'
            : i.owned
              ? '已拥有'
              : i.gold
                ? i.gold.toLocaleString() + ' 金'
                : i.id === 'archmage'
                  ? '60 印章'
                  : i.id === 'aurora'
                    ? '40 印章'
                    : '条件解锁'
        );
      }
    } else if (tab === 'enhance' && data.catalog) {
      const slot = rankSlot,
        lv = rank(slot),
        cost = data.catalog.forge[lv],
        active = current(slot);
      const [key, step] = C.upgrades[slot],
        label = C.stats[key].replace('%', ''),
        unit = C.stats[key].includes('%') ? '%' : '';
      const g = el(main, 'div', '', 'vRanks');
      for (const k of Object.keys(C.upgrades)) {
        const x = btn(
          g,
          '',
          () => {
            rankSlot = k;
            render();
          },
          slot === k ? 'sel' : ''
        );
        const img = el(x, 'img');
        img.src = itemArt(k, current(k)?.q ?? 2).url;
        img.alt = '';
        el(x, 'span', C.slots[k] + ' +' + rank(k));
        x.dataset.slot = k;
      }
      const stage = el(main, 'div', '', 'vStage');
      preview(
        el(stage, 'div', '', 'vhero'),
        slot === 'wand' && cost ? { ...me, glory: { ...me.glory, plus: lv + 1 } } : me
      );
      const d = el(stage, 'div', '', 'vSummary');
      el(d, 'b', (active?.name || (slot === 'wand' ? '基础武器' : '空位')) + ' +' + lv);
      el(
        d,
        'strong',
        label + ' +' + step * lv + unit + (cost ? ' → +' + step * (lv + 1) + unit : ' · 已满级')
      );
      if (['crit', 'speed'].includes(key))
        el(d, 'small', !world && stats[key] >= 15 ? '已达 15% 上限，当前配装无额外收益' : '装备合计上限 15%');
      if (cost) {
        const bill = cost[0].toLocaleString() + ' 金 + ' + cost[1] + ' 印章';
        el(d, 'small', bill);
        if (inside) el(d, 'small', '请返回室外强化');
        else if (world && slot !== 'wand') el(d, 'small', '此部位在幻术大陆开放');
        else if (!active && slot !== 'wand') el(d, 'small', '请先穿戴' + C.slots[slot]);
        else if (world && !data.catalog.smith) el(d, 'small', '请前往培根魔术或魔术服饰店');
        else if (!world && !nearby('forge')) navigate(d, 'forge');
        else {
          const short = data.gold < cost[0] || data.stamps < cost[1];
          btn(
            d,
            short ? '金币或印章不足' : '强化至 +' + (lv + 1),
            () =>
              ask('消耗 ' + bill + '，将' + C.slots[slot] + '栏强化到 +' + (lv + 1) + '？', () =>
                issue('enhance', { slot, level: lv })
              ),
            'sel'
          ).disabled = short;
        }
        if (slot === 'wand') el(d, 'small', '正在预览下一级武器特效');
      }
      el(main, 'p', '强化保留在部位上，换装不重置。武器两地通用，其余部位需穿戴并在幻术大陆生效。');
      if (!world) {
        if (nearby('forge')) btn(row(), '锻造 / 重铸 / 分解', () => open('forge'));
        else if (slot === 'wand' && !cost) navigate(row(), 'forge');
      }
    } else if (tab === 'looks' || tab === 'enhance') {
      el(main, 'p', '正在读取装备资料…');
    } else if (tab === 'bag') {
      const bar = el(main, 'div', '', 'vSwitch');
      for (const [id, name] of Object.entries({
        items: '装备材料',
        supply: '道具',
        coins: '银币',
        collection: '收藏',
      }))
        btn(
          bar,
          name,
          () => {
            section = id;
            render();
            main.scrollTop = 0;
          },
          section === id ? 'sel' : ''
        );
      if (section !== 'items') {
        const host = el(main, 'div', '', 'vAssets');
        if (world) islandBag(section, host);
        else if (section === 'supply') {
          el(host, 'p', '生命露 ×' + b.tonic + ' · 治疗药水 ×' + me.potions + '（优先使用生命露）');
          btn(host, '使用药水', () => issue('potion')).disabled = !(b.tonic || me.potions);
          btn(host, '回城卷轴 ×' + b.scroll, () => {
            issue('recall');
            close();
          }).disabled = !b.scroll;
          el(
            host,
            'p',
            '胖虎的把柄 ×' + (me.inventory?.dvd || 0) + (me.skewer ? ' · 烤串 ×1' : '') + ' · 返回主岛使用'
          );
        } else if (section === 'coins') {
          el(host, 'p', '行走自由女神半美元 ×' + (me.silver?.walking || 0));
          el(host, 'p', '摩根银元 ×' + (me.silver?.morgan || 0));
          el(host, 'small', '回主岛找资深硬币玩家兑换。');
        } else {
          for (const [k, n] of Object.entries({
            f1: '碎片一',
            f2: '碎片二',
            f3: '碎片三',
            f4: '碎片四',
            book: '专业纸牌技巧',
            bear: '巨型泰迪熊',
          }))
            el(host, 'p', n + (me.collection?.[k] ? ' · 已获得' : ' · 未获得'));
          el(host, 'small', '回主岛找红桃七兑换或查看详情。');
        }
      } else {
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
          if (!max) return notice('没有可丢弃的物品');
          ask(
            '队友可直接捡，30 秒后公开，3 分钟后消失。',
            (n) => issue('drop', k === 'gold' ? { gold: n } : { qty: { [k]: n } }),
            { name: k === 'gold' ? '金币' : materials[k], max }
          );
        }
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
        btn(row(), name + (owned ? ' · 已拥有' : ' · ' + n + ' 枚印章') + ' · 预览', () => {
          const k = id === 'archmage' ? 'title' : 'ring';
          fitting[k] = id;
          open('looks', k);
        });
      }
      for (const [id, price] of [
        ['scroll', '300 金'],
        ['tonic', '120 金'],
        ['rune', '1500 金 + 5 印章'],
      ])
        btn(row(), materials[id] + ' · ' + price + '  持有 ' + b[id], () => issue('buy', { id }));
    } else if (tab === 'sell' || tab === 'forge') {
      const forge = tab === 'forge';
      if (forge) {
        btn(row(), '强化装备 · 最高 +5', () => open('enhance'), 'sel');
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
      el(main, 'p', '边境猎场 · 建议 18–20 级 · 有高阶精英和领主');
      for (const z of C.frontiers)
        btn(row(), z.name + ' · Lv.20', () => {
          guide(z);
          close();
        });
      for (const h of C.houses.filter((h) => h.role))
        btn(main, h.name, () => {
          guide({ name: h.name, x: h.nx, z: h.nz });
          close();
        });
    }
    if (!inside && tab === 'bag' && section === 'items') loot(main);
    el(main, 'div', status, 'vnotice').setAttribute('role', 'status');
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
      if (!m.catalog && data?.me.id === m.me.id && data.me.version === m.me.version) m.catalog = data.catalog;
      data = m;
      onPack(m);
      drawQuest();
      if (!t) render();
    } else if (m.type === 'glory' && dlg.open && tab === 'looks') {
      if (m.message) {
        const n = dlg.querySelector('.vnotice');
        if (n) n.textContent = m.message;
        notice(m.message);
      }
      return false;
    } else if (m.type === 'veilNote') {
      const n = dlg.querySelector('.vnotice');
      if (n) n.textContent = m.text;
      if (journal?.open) journal.querySelector('#journalStats').textContent = m.text;
      notice(m.text);
    } else if (m.type === 'veilNear') {
      near = m.near;
      drops = m.drops;
      if (['trade', 'bag'].includes(tab)) render();
    } else if (m.type === 'veilDeal') {
      journal?.close();
      dismiss();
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
    close,
    refreshBag() {
      if (dlg.open && tab === 'bag' && section !== 'items') render();
    },
    reset() {
      dismiss();
      journal?.close();
      data = undefined;
      fitting = {};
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
