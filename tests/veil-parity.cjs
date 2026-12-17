'use strict';
const { run, start, stop, db, join, base } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
const { makeItem } = require('../server/veil');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
run(async () => {
  await start();
  const key = 'parity-hud-31',
    a = await join('mentalist', key);
  a.send({ type: 'veil', op: 'get' });
  const bag = (await a.take('veilPack')).b;
  await stop();
  const d = new DB(db);
  const pets = {
    pets: { SA: { n: 1, xp: 45, bond: 25 } },
    active: 'SA',
    mode: 'follow',
    boxes: 2,
    food: 3,
    shards: 24,
  };
  const gear = {
    owned: ['wand-heart', 'robe-heart', 'hat-heart', 'wand-nova'],
    wandId: 'wand-heart',
    hatId: 'hat-heart',
    robeId: 'robe-heart',
    glory: { plus: 4, stamps: 199 },
  };
  d.prepare(
    "update characters set name='星月',room='veil',hall=1,level=10,x=0,z=4,hp=245,xp=910,gold=200000,gear_json=?,pets_json=?"
  ).run(JSON.stringify(gear), JSON.stringify(pets));
  bag.gear = Array.from({ length: 11 }, (_, i) =>
    makeItem(['neck', 'feet', 'left', 'charm', 'right'][i % 5], [4, 1, 2, 3, 0, 2, 3, 1, 4, 2, 0][i])
  );
  for (const i of bag.gear.slice(0, 5)) bag.wear[i.slot] = i.id;
  bag.skills.summon = { path: 0, lv: 3 };
  bag.gem = 68;
  bag.rune = 12;
  bag.tonic = 3;
  bag.scroll = 5;
  d.prepare('insert or replace into veil_pack values(?,?,?)').run(a.id, 1, JSON.stringify(bag));
  const i = makeItem('neck', 4);
  const item = {
    id: 'pendant',
    owner: a.id,
    room: 'veil',
    wild: 'gear',
    x: 0,
    z: 0.8,
    label: '传说 · ' + i.name,
    until: Date.now() + 120000,
    unlock: Date.now() + 30000,
    o: { gold: 0, qty: {}, items: [i], ids: [i.id] },
  };
  const coin = {
    ...item,
    id: 'coin',
    wild: 'coin',
    label: '50 金币',
    x: 3,
    z: 2,
    o: { gold: 50, qty: {}, items: [], ids: [] },
  };
  for (const g of [item, coin])
    d.prepare('insert into veil_ground values(?,?,?)').run(g.id, g.until, JSON.stringify(g));
  await start();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => {
      console.log(e.stack?.slice(0, 400));
      errors.push(e.message);
    });
    page.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    page.setDefaultTimeout(12000);
    await page.addInitScript((token) => localStorage.setItem('mw_device_token_v1', token), key);
    const shot = async (name) => {
      if (process.env.VEIL_PREVIEWS) await page.screenshot({ path: 'backups/' + name + '32.png' });
    };
    const click = async (sel) => page.locator(sel).first().click();
    const button = async (name) => page.getByRole('button', { name, exact: true }).first().click();
    await page.addInitScript(() => {
      window.sfxFired = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.getChannelData(0).some((v) => Math.abs(v) > 0.001))
          window.sfxFired.push(this.buffer.duration);
        return start.apply(this, args);
      };
    });
    await page.goto('http://' + base + '/veil.html');
    await page.locator('#goldText').filter({ hasText: '200050' }).waitFor();
    assert(d.prepare("select id from veil_ground where id='pendant'").get());
    await click('#classBtns button:last-child');
    await page.getByText('火灵·攻击', { exact: true }).first().waitFor({ state: 'attached' });
    await page.waitForTimeout(650);
    await shot('fire');
    assert.equal(await page.locator('#petPvp').isVisible(), false);
    await click('#classBtns button:last-child');
    await shot('orders');
    await click('[data-order=follow]');
    await page.getByText('火灵·跟随', { exact: true }).first().waitFor({ state: 'attached' });
    await click('#classBtns button:last-child');
    await click('[data-order=stop]');
    await page.getByText('火灵·停止', { exact: true }).first().waitFor({ state: 'attached' });
    await click('#classBtns button:last-child');
    await click('[data-order=recall]');
    await page.getByText('通灵', { exact: true }).first().waitFor({ state: 'attached' });
    await click('#btnBoards');
    await page.locator('.rankRow.mine').waitFor();
    await shot('board');
    await click('[data-boardtab=time]');
    await page.locator('[data-boardtab=time].active').waitFor();
    await click('#raceRanking');
    await button('胜场');
    await page.getByText('还没有纪录，来跑第一场吧。').first().waitFor();
    await click('#closeBoards');
    await click('#btnPets');
    await page.locator('#petGrid .petCell.active').waitFor();
    assert.equal(await page.locator('#petGrid .petCell').count(), 52);
    await click('[data-care=pat]');
    await page.locator('#petBond').filter({ hasText: '27' }).waitFor();
    await shot('pets');
    await click('#closePets');
    await click('#btnBag');
    await page.locator('.vslots img').first().waitFor();
    await shot('gear');
    await button('外观');
    await click('[data-look=ace]');
    await page.getByText(/牌灵 .*♠1\/13/).waitFor();
    await shot('limited');
    await button('称号');
    await click('[data-look=archmage]');
    await button('光环');
    await click('[data-look=aurora]');
    await button('拖尾');
    await click('[data-look=rainbow]');
    await page.waitForTimeout(550);
    await shot('looks');
    await button('强化');
    await click('[data-slot=robe]');
    await shot('enhance');
    await button('背包');
    await shot('bag');
    assert.equal(await page.locator('.vInventory .vTile').count(), 48);
    assert.equal(await page.locator('.vInventory img').count(), 11);
    assert(await page.locator('.vInventory').evaluate((g) => g.scrollWidth <= g.clientWidth + 2));
    await click('.vInventory .vTile:nth-child(7)');
    await button('穿戴');
    await page.getByRole('button', { name: '卸下', exact: true }).waitFor();
    await click('dialog.vpanel[open] header button');
    await page.evaluate(() => {
      const n = document.getElementById('interactPrompt');
      window.flashes = 0;
      new MutationObserver(() => {
        if (!n.hidden && n.textContent.includes('拾取')) window.flashes++;
      }).observe(n, { subtree: true, childList: true, attributes: true });
    });
    await page.keyboard.down('w');
    await page.locator('#toast').filter({ hasText: '拾取 传说' }).waitFor();
    await page.keyboard.up('w');
    assert.equal(await page.evaluate(() => window.flashes), 0);
    assert.equal(d.prepare('select count(*) n from veil_ground').get().n, 0);
    assert.equal(JSON.parse(d.prepare('select json from veil_pack').get().json).gear.length, 12);
    await page.setViewportSize({ width: 1120, height: 740 });
    await click('#btnBag');
    await shot('desktop');
    assert(await page.evaluate(() => window.sfxFired.length > 3), 'nonempty Web Audio buffers started');
    assert.deepEqual(errors, []);
    console.log(
      'PASS mainland pet care, 52 cards, leaderboard tabs, helper, spirit orders, bag, gear pickup, no flash'
    );
  } finally {
    await browser.close();
    d.close();
  }
});
