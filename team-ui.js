// Shared by the island and the mainland. Team state and permissions come from the server.
export function createSquad({ send, notice, interrupt = () => {} }) {
  const button = document.getElementById('btnSquad');
  const box = document.createElement('dialog');
  box.className = 'vpanel squadPanel';
  document.body.append(box);
  box.onkeydown = (e) => e.stopPropagation();
  let state = {},
    peers = [],
    timer;
  const issue = (op, extra = {}) => send({ type: 'squad', op, ...extra });
  function el(tag, text, parent = box) {
    const n = document.createElement(tag);
    n.textContent = text;
    parent.append(n);
    return n;
  }
  function action(parent, text, op, params) {
    const b = el('button', text, parent);
    b.onclick = () => issue(op, params);
  }
  function row() {
    const n = el('div', '');
    n.className = 'vrow';
    return n;
  }
  function render() {
    const { leader, me, members = [], invite } = state;
    box.replaceChildren();
    const h = el('header', '');
    el('b', '组队 · ' + members.length + '/5', h);
    el('button', '关闭', h).onclick = () => box.close();
    el('small', '怪物掉落前 30 秒限击杀者和队友拾取。谁捡谁得，之后所有人都能捡。');
    if (invite) {
      const r = row();
      el('b', invite.name + ' 邀请你组队', r);
      action(r, '接受', 'accept', { key: invite.key });
      action(r, '拒绝', 'decline');
    }
    for (const q of members) {
      const r = row();
      el(
        'span',
        (leader === q.id ? '★ ' : '') +
          q.name +
          (q.id === me ? '（我）' : '') +
          ' · ' +
          ({ world: '主岛', veil: '幻术大陆', offline: '离线' }[q.room] || '其他区域'),
        r
      );
      if (leader === me && q.id !== me) action(r, '移出', 'kick', { to: q.id });
    }
    const ops = row();
    if (leader) action(ops, '退出队伍', 'leave');
    else if (!invite) action(ops, '创建队伍', 'create');
    action(ops, '刷新', 'list');
    if (!invite && (!leader || leader === me) && members.length < 5) {
      el('b', '同地图可邀请的玩家');
      const list = el('section', '');
      for (const q of peers)
        if (!members.some((a) => a.id === q.id) && q.id !== me)
          action(list, '邀请 ' + q.name + ' · Lv.' + q.level, 'invite', { to: q.id });
      if (!list.children.length) el('p', '暂无可邀请的玩家', list);
    }
    el('small', '').className = 'squadMessage';
  }
  button.onclick = () => {
    interrupt();
    render();
    box.showModal();
    issue('list');
  };
  function receive(m) {
    if (m.type === 'squadNote') {
      if (box.open) box.querySelector('.squadMessage').textContent = m.text;
      else notice(m.text);
      return true;
    }
    if (m.type !== 'squadState') return false;
    const fresh = m.invite && m.invite.key !== state.invite?.key;
    state = m;
    if (m.peers) peers = m.peers;
    button.querySelector('span').textContent = m.invite
      ? '邀请'
      : m.members.length
        ? '队 ' + m.members.length
        : '组队';
    button.classList.toggle('invited', !!m.invite);
    if (fresh) notice(m.invite.name + ' 邀请你组队 · 点左侧「邀请」');
    if (box.open) render();
    clearTimeout(timer);
    if (m.members.length || m.invite) timer = setTimeout(() => issue('list'), box.open ? 4500 : 12000);
    return true;
  }
  return {
    receive,
    canPick: (g, t) =>
      !g.owner || g.unlock <= t || state.me === g.owner || state.members?.some((q) => q.id === g.owner),
    member: (id) => state.members?.some((q) => q.id === id),
    reset() {
      clearTimeout(timer);
      state = {};
      peers = [];
      box.close();
      button.querySelector('span').textContent = '组队';
      button.classList.remove('invited');
    },
  };
}
