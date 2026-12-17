'use strict';
// Optional. Only uses the ephemeral server created by local-world.cjs.
const assert = require('node:assert/strict'),
  DB = require('better-sqlite3');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { run, join, start, stop, db, base } = require('./local-world.cjs');
const { randomUUID } = require('node:crypto');
run(async () => {
  const keys = [randomUUID(), randomUUID()];
  await start();
  await join('stage', keys[0]);
  await join('card', keys[1]);
  await stop();
  const d = new DB(db);
  d.prepare("UPDATE characters SET x=0,z=4,room='veil',hall=1,gold=10000,level=10,hp=160").run();
  d.close();
  await start();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const errors = [],
      files = [];
    const [a, b] = await Promise.all(
      keys.map(async (token, i) => {
        const page = await browser.newPage({
          viewport: i ? { width: 390, height: 844 } : { width: 900, height: 580 },
          hasTouch: !!i,
        });
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('request', (r) => {
          if (r.url().endsWith('.glb')) files.push(r.url());
        });
        await page.addInitScript((k) => localStorage.setItem('mw_device_token_v1', k), token);
        await page.goto('http://' + base + '/veil.html');
        await page.waitForSelector('#skills button');
        return page;
      })
    );
    const click = async (p, n) => p.getByRole('button', { name: n, exact: true }).click({ timeout: 15000 });
    await click(a, '交易');
    await click(a, '邀请 测card');
    await click(b, '接受邀请');
    await a.locator('dialog input').first().fill('121');
    await click(a, '提交报价 · 双方重新锁定');
    await b.getByText(/提供 121 金币/).waitFor();
    await click(b, '锁定当前报价');
    await a.getByText(/测card 提供 .*已锁定/).waitFor();
    await click(a, '锁定当前报价');
    await click(a, '确认成交');
    await b.getByText(/测stage 提供 .*已确认/).waitFor();
    await click(b, '确认成交');
    await b.locator('dialog').waitFor({ state: 'hidden' });
    await click(b, '装备');
    await b.getByText(/10,121 金/).waitFor();
    assert.equal(await b.locator('.vslots button').count(), 8);
    assert(await b.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 2));
    assert.deepEqual(files, []);
    await a.keyboard.down('w');
    await a.waitForTimeout(2500);
    await a.keyboard.up('w');
    const text = await a.locator('#place').innerText();
    assert(!text.endsWith('0, 4'), text);
    assert.deepEqual(errors, []);
    await a.close();
    await b.close();
    console.log('PASS two browser sessions, offer, confirmation, mobile layout, zero town GLBs, movement', text);
  } finally {
    await browser.close();
  }
});
