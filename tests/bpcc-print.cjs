// BPCC 印厂协议测试：领料→印刷→卖回 + 距离校验 + 库存持久化。用 local-world 临时服，不碰正式库。
'use strict';
const { start, stop, base } = require('./local-world.cjs');
const WebSocket = require('ws');
const crypto = require('crypto');
const URL = 'ws://' + base + '/ws';
const TOKEN = 'bpcc-' + crypto.randomUUID();
const PRICES = { normal: 10, gold: 80, glow: 250 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Client {
  constructor(label) { this.label = label; this.messages = []; this.waiters = []; this.ws = null; this.session = null; this.combat = null; this.npcList = null; }
  async connect(token) {
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => {
      let msg; try { msg = JSON.parse(raw); } catch { return; }
      this.messages.push(msg);
      if (msg.type === 'session') this.session = msg;
      if (msg.type === 'combat') this.combat = msg.character;
      if (msg.type === 'npcList') this.npcList = msg.items;
      this.waiters = this.waiters.filter(w => {
        let ok = false; try { ok = w.pred(msg); } catch {}
        if (ok) { clearTimeout(w.timer); w.resolve(msg); return false; }
        return true;
      });
    });
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.send({ type: 'hello', token });
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  waitFor(pred, timeout = 8000, label = 'message') {
    const found = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const w = { pred, resolve, timer: setTimeout(() => { this.waiters = this.waiters.filter(x => x !== w); reject(new Error(this.label + ' timeout waiting ' + label)); }, timeout) };
      this.waiters.push(w);
    });
  }
  async waitSession(status, timeout = 8000) { return this.waitFor(m => m.type === 'session' && m.status === status, timeout, 'session ' + status); }
  async nextAfter(fromIdx, pred, timeout = 8000, label = 'msg') {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const m = this.messages.slice(fromIdx).find(pred);
      if (m) return m;
      await sleep(50);
    }
    throw new Error(this.label + ' timeout waiting (after #' + fromIdx + ') ' + label);
  }
  close() { try { this.ws && this.ws.close(); } catch {} }
}
function assert(cond, msg) { if (!cond) throw new Error('ASSERT FAIL: ' + msg); console.log('OK', msg); }

async function main() {
  await start();
  const c = new Client('印工');
  try {
    await c.connect(TOKEN);
    await c.waitSession('need_create');
    c.send({ type: 'createCharacter', name: '印工测试', color: 0x6d4fa3, classId: 'stage' });
    const sa = await c.waitSession('alive');
    assert(sa.character.gold === 50, 'created with 50g');
    await sleep(500);
    const npcIds = (c.npcList || []).map(n => n.id);
    assert(npcIds.includes('bpcc-boss') && npcIds.includes('bpcc-printer'), 'npcList contains bpcc boss+printer');

    const move = async (x, z) => { c.send({ type: 'move', x, y: 0, z, rot: 0, hall: false, driving: false }); await sleep(350); };
    const askState = async () => {
      const from = c.messages.length;
      c.send({ type: 'getBpcc' });
      return (await c.nextAfter(from, m => m.type === 'bpccState', 8000, 'bpccState')).state;
    };
    const askNotice = async (sendFn, needle) => {
      const from = c.messages.length;
      sendFn();
      const m = await c.nextAfter(from, m => m.type === 'notice' && String(m.text || '').includes(needle), 8000, 'notice:' + needle);
      return m.text;
    };

    // 1) 出生点直接领料应被距离拒绝
    await askNotice(() => c.send({ type: 'bpccTake' }), '请走到原料棚前');
    console.log('OK distance rejection at spawn');

    // 2) 原料棚领料
    await move(40, 24); await move(84.5, 18.5);
    let st = await askState();
    assert(st.paper === 0 && st.ink === 0, 'initial materials 0');
    st = await (async () => { // take 会直接推 bpccState，用 nextAfter 捕获
      const from = c.messages.length;
      c.send({ type: 'bpccTake' });
      return (await c.nextAfter(from, m => m.type === 'bpccState', 8000, 'bpccState after take')).state;
    })();
    assert(st.paper === 1 && st.ink === 1, `took materials paper=${st.paper} ink=${st.ink}`);
    await askNotice(() => c.send({ type: 'bpccTake' }), '刚领过');
    console.log('OK take cooldown notice');

    // 3) 印刷机开印
    await move(84.5, 29.5);
    const fromFx = c.messages.length;
    st = await (async () => {
      const from = c.messages.length;
      c.send({ type: 'bpccPrint' });
      return (await c.nextAfter(from, m => m.type === 'bpccState', 8000, 'bpccState after print')).state;
    })();
    const kind = ['normal', 'gold', 'glow'].find(k => st[k] > 0);
    assert(!!kind, 'printed a deck, kind=' + kind);
    assert(st.paper === 0 && st.ink === 0, 'materials consumed');
    const fx = c.messages.slice(fromFx).find(m => m.type === 'bpccPrintFx');
    assert(fx && fx.kind === kind, 'bpccPrintFx broadcast kind=' + (fx && fx.kind));

    // 4) 立刻再印应被冷却/缺料拒绝
    const from2 = c.messages.length;
    c.send({ type: 'bpccPrint' });
    const rej = await c.nextAfter(from2, m => m.type === 'notice' && /冷却|不够/.test(m.text || ''), 8000, 'second print rejection');
    console.log('OK second print rejected:', rej.text);

    // 5) 厂长处卖回
    await move(83.5, 24);
    const goldBefore = sa.character.gold;
    assert(goldBefore === 50, 'gold still 50 before sell, got ' + goldBefore);
    st = await (async () => {
      const from = c.messages.length;
      c.send({ type: 'bpccSell', kind });
      return (await c.nextAfter(from, m => m.type === 'bpccState', 8000, 'bpccState after sell')).state;
    })();
    assert(st[kind] === 0, 'deck sold, ' + kind + '=0');
    // combat 更新可能紧随状态消息，轮询金币
    for (let i = 0; i < 40 && !(c.combat && c.combat.gold === 50 + PRICES[kind]); i++) await sleep(100);
    assert(c.combat && c.combat.gold === 50 + PRICES[kind], `gold after sell = ${c.combat && c.combat.gold} (expected ${50 + PRICES[kind]})`);

    // 6) 持久化：断线重连后 bpcc 状态仍在
    c.close(); await sleep(500);
    const c2 = new Client('印工2');
    try {
      await c2.connect(TOKEN);
      const s2 = await c2.waitSession('alive');
      assert(s2.character.bpcc && s2.character.bpcc.paper === 0 && s2.character.bpcc[kind] === 0, 'bpcc persisted after relogin: ' + JSON.stringify(s2.character.bpcc));
      assert(s2.character.gold === 50 + PRICES[kind], 'gold persisted after relogin');
    } finally { c2.close(); }
    console.log('ALL BPCC TESTS PASSED');
  } finally {
    c.close();
    await stop();
  }
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
