// Actual island and mainland panels share markup, events and save revisions.
export function communityPanels({
  send,
  myId,
  clock,
  showToast,
  interrupt = () => {},
  onPets,
  mainland = false,
}) {
  const Rules = globalThis.MagicCombat;
  /* 金币榜 / 在线时间榜 */
  let raceRows,
    raceTab = 0;
  const time = (ms) =>
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(Math.floor(ms % 1000)).padStart(3, '0');
  if (mainland) {
    document.getElementById('raceRanking').onclick = () => {
      boardTab = 'race';
      renderBoards();
      send({ type: 'race', action: 'board' });
    };
  }
  let boardData = null,
    boardTab = 'gold';
  const fmtOnline = (s) => {
    s = Math.max(0, Math.round(s || 0));
    const h = (s / 3600) | 0,
      m = ((s % 3600) / 60) | 0,
      sec = s % 60;
    return h > 0 ? `${h}小时${m}分` : m > 0 ? `${m}分${sec}秒` : `${sec}秒`;
  };
  function renderBoards() {
    const body = document.getElementById('boardBody'),
      meEl = document.getElementById('boardMe');
    if (!body) return;
    document
      .querySelectorAll('[data-boardtab]')
      .forEach((b) => b.classList.toggle('active', b.dataset.boardtab === boardTab));
    if (mainland) document.getElementById('raceRanking').classList.toggle('active', boardTab === 'race');
    if (boardTab === 'race') {
      meEl.replaceChildren();
      body.replaceChildren();
      const tabs = document.createElement('div');
      tabs.className = 'questTabs';
      meEl.append(tabs);
      ['最快单圈', '三圈总时', '胜场'].forEach((name, i) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.classList.toggle('active', raceTab === i);
        b.onclick = () => {
          raceTab = i;
          renderBoards();
        };
        tabs.append(b);
      });
      const rows = raceRows?.[raceTab] || [];
      if (!rows.length) body.textContent = raceRows ? '还没有纪录，来跑第一场吧。' : '正在读取榜单…';
      for (const [i, r] of rows.entries()) {
        const row = document.createElement('div');
        row.className = 'rankRow';
        body.append(row);
        for (const v of [i + 1, r.name, raceTab === 2 ? r.value + ' 胜' : time(r.value)]) {
          const cell = document.createElement('span');
          cell.textContent = v;
          row.append(cell);
        }
        row.children[1].style.flex = 1;
      }
      return;
    }
    if (!boardData) {
      body.innerHTML = '<div class="qHint">正在读取榜单……</div>';
      return;
    }
    const me = boardData.me || {};
    if (meEl)
      meEl.textContent = `我的排名：金币第 ${me.goldRank || '—'} 名（${me.gold || 0} 金币） · 在线第 ${me.timeRank || '—'} 名（${fmtOnline(me.seconds)}）`;
    const rows = boardTab === 'gold' ? boardData.gold || [] : boardData.time || [];
    if (!rows.length) {
      body.innerHTML = '<div class="qHint">暂时还没有数据。</div>';
      return;
    }
    const medal = (r) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : r);
    body.replaceChildren();
    rows.forEach((r, i) => {
      const div = document.createElement('div');
      const mine = r.id === myId();
      div.className = mine ? 'rankRow mine' : 'rankRow';
      const rank = document.createElement('b');
      rank.style.cssText = 'width:34px;text-align:center;flex:none';
      rank.textContent = medal(i + 1);
      const nm = document.createElement('span');
      nm.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      nm.textContent = `${r.name || '访客'}${boardTab === 'gold' && r.level ? ` · Lv.${r.level}` : ''}${r.online ? ' · ●在线' : ''}`;
      const val = document.createElement('b');
      val.style.cssText = 'flex:none';
      val.textContent = boardTab === 'gold' ? `🪙 ${r.gold || 0}` : fmtOnline(r.seconds);
      div.append(rank, nm, val);
      body.append(div);
    });
  }
  function openBoards() {
    interrupt();
    const d = document.getElementById('boardDialog');
    if (!d) return;
    renderBoards();
    if (!d.open) d.showModal();
    send({ type: 'leaderboard' });
  }
  document.getElementById('btnBoards')?.addEventListener('click', openBoards);
  document
    .getElementById('closeBoards')
    ?.addEventListener('click', () => document.getElementById('boardDialog')?.close());
  /* 牌灵馆 */
  const PET_SUITS_CLIENT = [
    ['S', '♠ 黑桃', '一阶 · 礼帽兔'],
    ['H', '♥ 红心', '二阶 · 绒尾狐'],
    ['C', '♣ 梅花', '三阶 · 四叶猫'],
    ['D', '♦ 方块', '四阶 · 折纸犬'],
  ];
  const PET_RANKS_CLIENT = Rules.petRanks.slice().reverse();
  const PET_STEPS_CLIENT = Rules.petSteps;
  const PET_SHARD_VALUE = { D: 3, C: 5, H: 8, S: 10 };
  let petData = null,
    petSelected = null,
    petSplitArmedAt = 0,
    petRevealTimer = 0,
    petRevealDone = false;
  function petSuitOf(id) {
    return PET_SUITS_CLIENT.find((s) => s[0] === id?.[0]);
  }
  function petInfoClient(id) {
    const entry = petData?.pets?.[id];
    const xp = entry?.xp || 0;
    const level = PET_STEPS_CLIENT.filter((v) => xp >= v).length;
    const suit = petSuitOf(id);
    return {
      entry: entry || null,
      n: entry?.n || 0,
      xp,
      level,
      next: PET_STEPS_CLIENT[level] ?? null,
      lock: !!entry?.lock,
      animal: suit ? suit[2].split('· ')[1] : '',
      suitName: suit ? suit[1] : '',
    };
  }
  function petSend(action, cardId, options = {}) {
    if (!petData) return showToast('牌灵数据还没加载，先等进入世界。');
    send({
      type: 'petAction',
      requestId: crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      ...options,
      action,
      cardId: cardId || '',
      expectedRevision: petData.revision || 0,
    });
  }
  function showPetReveal(cardId) {
    const rev = document.getElementById('petReveal'),
      img = document.getElementById('petRevealImg'),
      txt = document.getElementById('petRevealText');
    if (!rev || !img) return;
    petRevealDone = false;
    rev.hidden = false;
    img.src = `/cardspirit/sprites/${cardId[0]}-back.png`;
    if (txt) txt.textContent = '牌盒在动，要打开吗？';
    clearTimeout(petRevealTimer);
    const flip = () => {
      if (petRevealDone) return;
      petRevealDone = true;
      img.src = `/cardspirit/sprites/${cardId}.png`;
      const inf = petInfoClient(cardId);
      if (txt) txt.textContent = `${inf.suitName}${cardId.slice(1)} · ${inf.animal}！拥有 ×${inf.n}`;
      clearTimeout(petRevealTimer);
      petRevealTimer = setTimeout(() => {
        rev.hidden = true;
      }, 2600);
    };
    petRevealTimer = setTimeout(flip, 750);
    rev.onclick = flip;
  }
  function petPatAnim(action = 'pat') {
    const wrap = document.getElementById('petStageWrap'),
      img = document.getElementById('petPreviewImg');
    if (!wrap || !img) return;
    img.classList.remove('petPat');
    void img.offsetWidth;
    img.classList.add('petPat');
    for (let i = 0; i < (action === 'bath' ? 7 : 3); i++) {
      const heart = document.createElement('div');
      heart.className = 'petHeart';
      heart.textContent = { bath: '◯', feed: '✧', play: '♠', call: '♫' }[action] || '❤';
      if (action === 'bath') heart.style.color = '#92e9ff';
      heart.style.animationDelay = i * 0.08 + 's';
      heart.style.left = 30 + Math.random() * 40 + '%';
      heart.style.top = '38px';
      wrap.append(heart);
      setTimeout(() => heart.remove(), 1700);
    }
  }
  const careLabels = { pat: '摸摸', bath: '洗澡', play: '逗牌', call: '呼唤' };
  let careTimer;
  function refreshCare() {
    const e = petData?.pets?.[petSelected],
      now = clock();
    for (const b of document.querySelectorAll('#petCareActions [data-care]')) {
      const id = b.dataset.care;
      const left = Math.max(0, Math.ceil(((e?.gains?.[id] || 0) - now) / 1000));
      const label = !e?.n
        ? '未拥有'
        : e.bond >= 100
          ? '已满'
          : left
            ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
            : '♥ +' + Math.min(Rules.petCare[id][0], 100 - (e.bond || 0));
      if (!b.lastElementChild) {
        b.textContent = careLabels[id];
        b.appendChild(document.createElement('small'));
      }
      b.disabled = !e?.n;
      b.classList.toggle('resting', left > 0 || e?.bond >= 100);
      if (b.lastElementChild.textContent !== label) b.lastElementChild.textContent = label;
    }
  }
  function renderPets() {
    const counts = document.getElementById('petCounts');
    if (!counts) return;
    if (!petData) {
      counts.textContent = '进入世界后显示牌灵数据。';
      return;
    }
    const st = petData;
    counts.textContent = `🍬 星糖 ×${st.food || 0}　🐾 出战 ${st.active ? petSuitOf(st.active)[1] + st.active.slice(1) : '无'}`;
    if (!petSelected || !PET_SUITS_CLIENT.some((s) => s[0] === petSelected[0]))
      petSelected = st.active || null;
    if (!petSelected) {
      for (const [s] of PET_SUITS_CLIENT) {
        const hit = PET_RANKS_CLIENT.find((r) => st.pets[s + r]?.n);
        if (hit) {
          petSelected = s + hit;
          break;
        }
      }
    }
    if (!petSelected) petSelected = 'SA';
    const inf = petInfoClient(petSelected);
    const owned = inf.n > 0;
    document.getElementById('petPreviewImg').src = `/cardspirit/sprites/${petSelected}.png`;
    document.getElementById('petInfoName').textContent =
      `${inf.suitName}${petSelected.slice(1)} · ${inf.animal}`;
    document.getElementById('petInfoMeta').textContent = owned
      ? `拥有 ×${inf.n} · Lv.${inf.level} · 成长 ${inf.xp}${inf.next ? ` / ${inf.next}（下一级）` : '（已满级）'}${st.active === petSelected ? ' · ⭐ 出战中' : ''}${inf.lock ? ' · 🔒 已锁定' : ''}`
      : '尚未拥有——打怪开红牌盒，或攒 12 碎片兑换。';
    const bar = document.getElementById('petXpBar');
    if (bar) {
      const prev = PET_STEPS_CLIENT[inf.level - 1] || 0,
        nxt = inf.next || 70;
      bar.style.width =
        (inf.next ? Math.min(100, Math.round(((inf.xp - prev) / Math.max(1, nxt - prev)) * 100)) : 100) + '%';
    }
    const line = document.getElementById('petInfoLine');
    const stats = Rules.companion(petSelected, inf.xp);
    const bonus = {
      S: '双倍伤害',
      H: '为主人回复 ' + stats.heal + ' 点生命',
      C: '弹射 ' + stats.chain + ' 个额外目标',
      D: '给主人 ' + stats.shield + ' 点护盾，持续 5 秒',
    }[stats.suit];
    line.textContent = `每 ${(stats.interval / 1000).toFixed(2)} 秒攻击一次 · ${stats.reach} 米拾取\n${stats.chance}% 概率${bonus}`;
    const { bond, mood, title } = Rules.friendship(inf.entry, clock());
    document.getElementById('petBond').textContent = owned ? `♥ 亲密度 ${bond} / 100` : '图鉴预览';
    document.getElementById('petBondTrack').hidden = !owned;
    document.getElementById('petBondFill').style.width = bond + '%';
    document.getElementById('petMood').textContent = owned ? `${title} · ${mood}` : '';
    const steps = Math.floor(inf.entry?.walk || 0);
    document.getElementById('petWalk').textContent = !owned
      ? ''
      : bond >= 100
        ? '亲密度已满'
        : st.active === petSelected
          ? `遛弯 ${steps}/100 米 · 再走 ${100 - steps} 米 +1`
          : '召唤出战，一起遛弯';
    refreshCare();
    const mode = st.mode || 'passive';
    document
      .querySelectorAll('#petDialog [data-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    const toggle = document.getElementById('petPvp');
    toggle.checked = !!st.vsPlayers;
    toggle.disabled = mode === 'follow';
    if (mainland) toggle.parentElement.hidden = true;
    document.getElementById('petModeHelp').textContent =
      {
        active: '自动寻找 12 米内的敌人，离主人超过 20 米就返回。',
        passive: '优先协助你攻击，其次反击伤害你的敌人。',
        follow: '飞牌停止攻击，小伙伴继续拾取。',
      }[mode] +
      (mainland ? ' 大陆仅攻击怪物。' : mode !== 'follow' && st.vsPlayers ? ' 攻击玩家会解除自身保护。' : '');
    const setBtn = (id, txt, dis) => {
      const b = document.getElementById(id);
      if (b) {
        b.textContent = txt;
        b.disabled = !!dis;
        b.style.opacity = dis ? 0.45 : 1;
      }
    };
    setBtn('petOpenBtn', `📦 开盒 ×${st.boxes || 0}`, !(st.boxes > 0));
    setBtn('petRedeemBtn', `🧩 换高级牌灵 ${st.shards || 0}/12`, !(st.shards >= 12));
    setBtn('petFeedBtn', `🍬 喂星糖（${st.food || 0}）`, !owned || inf.xp >= 70 || !(st.food > 0));
    setBtn('petLockBtn', inf.lock ? '🔓 解锁' : '🔒 锁定', !owned);
    setBtn('petEquipBtn', st.active === petSelected ? '收回牌灵' : '召唤出战', !owned);
    const totalOwned = Object.values(st.pets || {}).reduce((a, e) => a + (e.n || 0), 0);
    const splitDis = !owned || inf.lock || (inf.n === 1 && st.active === petSelected) || totalOwned <= 1;
    setBtn(
      'petSplitBtn',
      Date.now() < petSplitArmedAt ? '再点一次确认分解' : `分解 +${PET_SHARD_VALUE[petSelected[0]]} 碎片`,
      splitDis
    );
    const grid = document.getElementById('petGrid');
    const fingerprint = [petSelected, st.active, ...Object.entries(st.pets).map(([k, e]) => k + e.n)].join(
      '|'
    );
    if (grid && grid.dataset.state !== fingerprint) {
      grid.dataset.state = fingerprint;
      grid.replaceChildren();
      for (const [skey, sname] of PET_SUITS_CLIENT) {
        const head = document.createElement('div');
        head.style.cssText = 'font-weight:800;color:#ffe6b0;margin:6px 0 3px;font-size:13px';
        head.textContent = sname;
        grid.append(head);
        const row = document.createElement('div');
        row.className = 'petGrid4';
        for (const r of PET_RANKS_CLIENT) {
          const id = skey + r,
            e = st.pets[id],
            n = e?.n || 0;
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className =
            'petCell' +
            (n ? '' : ' unowned') +
            (st.active === id ? ' active' : '') +
            (petSelected === id ? ' sel' : '');
          cell.title = `${sname}${r}${n ? ` ×${n}` : ' · 未拥有'}`;
          const im = document.createElement('img');
          im.src = `/cardspirit/sprites/${id}.png`;
          im.alt = id;
          im.loading = 'lazy';
          const lab = document.createElement('div');
          lab.textContent = r + (n ? `×${n}` : '');
          cell.append(im, lab);
          cell.addEventListener('click', () => {
            petFeedback('');
            petSelected = id;
            petSplitArmedAt = 0;
            renderPets();
          });
          row.append(cell);
        }
        grid.append(row);
      }
    }
  }
  const careText = {
    pat: '它蹭了蹭你的手。',
    bath: '洗好啦！它甩了你一身水。',
    play: '它接住了你抛出的牌。',
    call: '它听见了，朝你跑过来。',
    feed: '吃下了 1 颗星糖。',
    equip: '出战伙伴已更新。',
    split: '碎片已收好。',
    mode: '出战设置已保存。',
  };
  function petFeedback(text) {
    document.getElementById('petFeedback').textContent = text;
  }
  document
    .querySelectorAll('#petDialog [data-mode]')
    .forEach(
      (b) =>
        (b.onclick = () => petSend('mode', '', { mode: b.dataset.mode, vsPlayers: !!petData?.vsPlayers }))
    );
  document.getElementById('petPvp').onchange = (e) =>
    petSend('mode', '', { mode: petData?.mode || 'passive', vsPlayers: e.target.checked });
  document
    .querySelectorAll('#petDialog [data-care]')
    .forEach((b) => (b.onclick = () => petSend(b.dataset.care, petSelected)));
  function openPets() {
    interrupt();
    petFeedback('');
    send({ type: 'getPets' });
    const d = document.getElementById('petDialog');
    if (!d) return;
    renderPets();
    if (!d.open) d.showModal();
    clearInterval(careTimer);
    careTimer = setInterval(refreshCare, 1000);
  }
  document.getElementById('btnPets')?.addEventListener('click', openPets);
  document
    .getElementById('closePets')
    ?.addEventListener('click', () => document.getElementById('petDialog').close());
  document.getElementById('petDialog').addEventListener('close', () => {
    clearInterval(careTimer);
    clearTimeout(petRevealTimer);
    document.getElementById('petReveal').hidden = true;
  });
  document.getElementById('petOpenBtn')?.addEventListener('click', () => petSend('open'));
  document.getElementById('petRedeemBtn')?.addEventListener('click', () => petSend('redeem'));
  document.getElementById('petFeedBtn')?.addEventListener('click', () => petSend('feed', petSelected));
  document.getElementById('petStageWrap')?.addEventListener('click', (e) => {
    if (e.target.id === 'petReveal' || e.target.closest('#petReveal')) return;
    if (petInfoClient(petSelected).n > 0) {
      petSend('pat', petSelected);
    }
  });
  document.getElementById('petLockBtn')?.addEventListener('click', () => petSend('lock', petSelected));
  document.getElementById('petEquipBtn')?.addEventListener('click', () => petSend('equip', petSelected));
  document.getElementById('petSplitBtn')?.addEventListener('click', () => {
    if (Date.now() < petSplitArmedAt) {
      petSplitArmedAt = 0;
      petSend('split', petSelected);
    } else {
      petSplitArmedAt = Date.now() + 3000;
      renderPets();
      setTimeout(() => {
        if (Date.now() >= petSplitArmedAt) renderPets();
      }, 3100);
    }
  });
  document.querySelectorAll('[data-boardtab]').forEach((b) =>
    b.addEventListener('click', () => {
      boardTab = b.dataset.boardtab;
      renderBoards();
    })
  );
  function sync(st) {
    petData = st;
    if (document.getElementById('petDialog').open) renderPets();
  }
  function receive(data) {
    if (!['petsState', 'petsResult', 'leaderboard', 'raceBoard'].includes(data.type)) return false;
    if (data.type === 'raceBoard' && !mainland) return false;
    dispatch(data);
    return true;
  }
  function dispatch(data) {
    if (data.type === 'leaderboard') {
      boardData = data;
      renderBoards();
      return;
    }
    if (data.type === 'petsState' || data.type === 'petsResult') {
      if (data.state?.revision < petData?.revision) return;
      const before = petData?.pets?.[petSelected];
      petData = data.state;
      onPets(data);
      if (data.ok && data.drawnId) {
        petSelected = data.drawnId;
        petFeedback('');
        showPetReveal(data.drawnId);
      } else if (data.ok) {
        if (data.cardId && data.cardId !== petSelected) {
          renderPets();
          return;
        }
        const pet = petData.pets[petSelected];
        const gain = (pet?.bond || 0) - (before?.bond || 0);
        const growth = (pet?.xp || 0) - (before?.xp || 0);
        if (['feed', 'pat', 'play', 'bath', 'call'].includes(data.action)) petPatAnim(data.action);
        const reward =
          gain > 0
            ? ' 亲密度 +' + gain
            : careLabels[data.action]
              ? pet?.bond >= 100
                ? ' 亲密度已满'
                : ' 本次不重复加分'
              : '';
        petFeedback((careText[data.action] || '') + (growth > 0 ? ' 成长 +' + growth : '') + reward);
      } else if (data.message) petFeedback(data.message);
      if (data.walked) {
        const e = petData.pets[petData.active];
        showToast(
          '🐾 一起走了 100 米，亲密度 +1' + (e?.bond % 20 === 0 ? ' · ' + Rules.friendship(e).title : '')
        );
      }
      renderPets();
      return;
    }
    if (data.type === 'raceBoard') {
      raceRows = data.lists;
      renderBoards();
    }
  }
  return { receive, sync };
}
