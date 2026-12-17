'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { run, join, start, stop, db, base } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
run(async () => {
  const rooms = ['world', 'veil'];
  const token = (r) => 'touch36-' + r;
  await start();
  const users = {};
  for (const r of rooms) users[r] = (await join('stage', token(r))).id;
  await stop();
  const d = new DB(db);
  for (const r of rooms)
    d.prepare(
      'UPDATE characters SET level=10, room=?, hall=?, name=?, x=?, z=?, hp=10, potions=2 WHERE identity_id=?'
    ).run(
      r,
      +(r === 'veil'),
      r === 'veil' ? '星光' : '小月',
      r === 'veil' ? 0 : 125,
      r === 'veil' ? 4 : -123,
      users[r]
    );
  const current = (r) => d.prepare('SELECT hp,potions FROM characters WHERE identity_id=?').get(users[r]);
  await start();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const errors = [],
      styles = {};
    for (const touch of [true, false])
      for (const r of rooms) {
        const p = await browser.newPage({
          hasTouch: touch,
          viewport: touch ? { width: 390, height: 844 } : { width: 1152, height: 760 },
        });
        p.setDefaultTimeout(45000);
        p.on('pageerror', (e) => {
          console.error(e.message);
          errors.push(e.message);
        });
        await p.addInitScript((k) => localStorage.setItem('mw_device_token_v1', k), token(r));
        await p.goto('http://' + base + (r === 'veil' ? '/veil.html' : '/'), { waitUntil: 'commit' });
        await p
          .locator('#hudName')
          .filter({ hasText: r === 'veil' ? '星光' : '小月' })
          .waitFor();
        if (r === 'world') {
          await p.waitForSelector('#closeAccount2', { timeout: 7000 }).catch(() => {});
          if (await p.locator('#closeAccount2').isVisible()) await p.locator('#closeAccount2').click();
        }
        const btn = p.locator('#touchPotion');
        if (touch) {
          await p.locator('#touchPotion:enabled b').filter({ hasText: '2' }).waitFor();
          for (const [width, height] of [
            [390, 844],
            [844, 390],
            [568, 320],
            [360, 640],
          ]) {
            await p.setViewportSize({ width, height });
            const info = await p.evaluate(() => {
              const get = (id) => document.getElementById(id);
              const result = {};
              for (const id of ['touchPotion', 'btnJump', 'btnCast']) {
                const n = get(id),
                  s = getComputedStyle(n),
                  b = n.getBoundingClientRect();
                const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
                result[id] = {
                  w: b.width,
                  h: b.height,
                  x: b.x,
                  y: b.y,
                  hit: n.contains(top) ? 'ok' : top?.outerHTML.slice(0, 110),
                  radius: s.borderRadius,
                  background: s.backgroundImage,
                };
              }
              return result;
            });
            if (process.env.VEIL_PREVIEWS === '1' && width === 390)
              await p.screenshot({ path: 'backups/036/' + r + width + '.png' });
            for (const [id, b] of Object.entries(info)) {
              assert.equal(b.hit, 'ok', r + width + id + ' covered by ' + b.hit);
              assert.equal(b.radius, '50%');
              assert(Math.abs(b.w - b.h) < 0.1);
              assert(b.w >= 44);
            }
            assert.equal(info.touchPotion.x, info.btnJump.x);
            assert(info.touchPotion.y + info.touchPotion.h < info.btnJump.y);
            if (r === 'world') styles[width] = info;
            else assert.deepEqual(info, styles[width]);
          }
          const before = current(r);
          await btn.tap();
          await p.waitForSelector('#touchPotion:disabled');
          await p.locator('#touchPotion b').filter({ hasText: '1' }).waitFor();
          assert.match(await p.locator('#touchPotion span').innerText(), /^[123]秒$/);
          const after = current(r);
          assert.equal(after.potions, before.potions - 1);
          assert(after.hp > before.hp);
          const box = await btn.boundingBox();
          await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
          await p.waitForSelector('#touchPotion:enabled');
          assert.equal(current(r).potions, 1);
          await btn.tap();
          await p.locator('#touchPotion b').filter({ hasText: '0' }).waitFor();
          await p.locator('#touchPotion.empty span').filter({ hasText: '药水' }).waitFor();
          assert(await btn.isDisabled());
          assert.equal(current(r).potions, 0);
        } else {
          assert(!(await btn.isVisible()));
          assert(!(await p.locator('#btnCast').isVisible()));
          await p.locator('#abBasic').waitFor();
          await p.locator('#abPotion').waitFor();
        }
        console.log('PASS', r, touch ? 'mobile geometry, drink, cooldown, empty' : 'desktop action bar');
        await p.close();
      }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    d.close();
  }
});
