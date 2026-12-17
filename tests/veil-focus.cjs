'use strict';
const assert = require('node:assert/strict'),
  DB = require('better-sqlite3');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { run, start, stop, db, join, base } = require('./local-world.cjs');
run(async () => {
  const accounts = [
    ['focus-33-town', -8, 0],
    ['focus-33-near', 234, -211],
    ['focus-33-far', 234, -205],
  ];
  await start();
  for (const [key] of accounts) await join('stage', key);
  await stop();
  const d = new DB(db);
  const ids = d.prepare('select rowid from characters order by rowid').all();
  for (const [i, [, x, z]] of accounts.entries())
    d.prepare(
      "update characters set x=?,z=?,room='veil',hall=1,level=20,hp=250,gold=100000,gear_json=? where rowid=?"
    ).run(x, z, JSON.stringify({ glory: { plus: 4, stamps: 50 } }), ids[i].rowid);
  d.close();
  await start();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const errors = [];
    for (const [i, [token]] of accounts.entries()) {
      const page = await browser.newPage({
        hasTouch: i !== 2,
        viewport: i === 2 ? { width: 1100, height: 720 } : { width: 390, height: 844 },
      });
      page.setDefaultTimeout(20000);
      page.on('dialog', async (d) => {
        errors.push('Unexpected browser dialog ' + d.type());
        await d.dismiss();
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript((k) => localStorage.setItem('mw_device_token_v1', k), token);
      const button = (name) => page.getByRole('button', { name, exact: true }).first().click();
      const shot = async (name) => {
        if (process.env.VEIL_PREVIEWS) await page.screenshot({ path: 'backups/' + name + '33.png' });
      };
      await page.goto('http://' + base + '/veil.html');
      await page.locator('#hudName').filter({ hasText: '20' }).waitFor();
      if (!i) {
        await page.locator('#aim[hidden]').waitFor({ state: 'attached' });
        await page.locator('#btnBag').click();
        await button('强化');
        await button('强化至 +5');
        await page.locator('.vQuestion[open]').waitFor();
        await shot('confirm');
        await button('取消');
        await button('强化至 +5');
        await button('确认');
        await page.locator('.vSummary').filter({ hasText: '已满级' }).waitFor();
        await button('背包');
        await button('丢弃金币');
        const input = page.locator('.vQuestion input');
        await input.fill('0');
        await button('确认丢弃');
        await page.locator('.vQuestion [role=alert]').filter({ hasText: '整数' }).waitFor();
        await input.fill('13');
        await shot('quantity');
        await button('确认丢弃');
        await page.locator('dialog.vpanel[open] header small').filter({ hasText: '54,987' }).waitFor();
        console.log('PASS town hidden aim, cancel, confirm, numeric input, single debit');
      } else {
        await page.locator('#tfName').filter({ hasText: '深境' }).waitFor();
        await page.locator(i === 1 ? '#aim.lock' : '#aim.far').waitFor();
        await page.waitForTimeout(600);
        await shot(i === 1 ? 'near' : 'far');
        if (i === 1) {
          // Tap the visible boss on a portrait touchscreen, then release by turning.
          await page.touchscreen.tap(195, 402);
          await page.locator('#aim.lock[style*="left"]').waitFor();
          const hp = await page.locator('#tfHpText').textContent();
          await page.keyboard.press('f');
          await page.locator('#tfHpText').filter({ hasText: hp }).waitFor({ state: 'hidden' });
          assert(
            Number((await page.locator('#tfHpText').textContent()).split('/')[0]) < Number(hp.split('/')[0])
          );
          await page.mouse.move(190, 500);
          await page.mouse.down();
          await page.mouse.move(355, 500, { steps: 4 });
          await page.mouse.up();
          await page.locator('#aim:not([style*="left"])').waitFor({ state: 'attached' });
        }
        console.log('PASS', i === 1 ? 'front lock over closer side target, attack and turn' : 'out of range');
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
