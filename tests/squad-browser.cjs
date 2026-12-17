'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { run, join, start, stop, db, base } = require('./local-world.cjs');
const DB = require('better-sqlite3'),
  assert = require('node:assert/strict');
run(async () => {
  await start();
  const keys = ['squad-mobile-34', 'squad-captain-34'];
  for (const [i, token] of keys.entries()) await join(i ? 'stage' : 'card', token);
  await stop();
  const d = new DB(db);
  d.prepare(
    "update characters set x=125,z=-123,room='world',level=10,hp=160,name=case when class_id='stage' then '月光魔术师' else '蓝莓' end"
  ).run();
  d.close();
  await start();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const errors = [];
    const [b, a] = await Promise.all(
      keys.map(async (token, i) => {
        const p = await browser.newPage({
          viewport: i ? { width: 940, height: 600 } : { width: 390, height: 844 },
          hasTouch: !i,
        });
        p.setDefaultTimeout(45000);
        p.on('pageerror', (e) => {
          errors.push(e.message);
          console.error(e.message);
        });
        p.on('dialog', (dialog) => {
          errors.push(dialog.message());
          dialog.dismiss();
        });
        await p.addInitScript((k) => localStorage.setItem('mw_device_token_v1', k), token);
        await p.goto('http://' + base + '/', { waitUntil: 'commit' });
        await p.waitForSelector('#attackMode', { state: 'attached' });
        await p.waitForSelector('#closeAccount2', { timeout: 13000 }).catch(() => {});

        if (await p.locator('#closeAccount2').isVisible()) await p.locator('#closeAccount2').click();
        await p.waitForSelector('#attackMode[data-mode=peace]');
        return p;
      })
    );
    const shot = async (p, name) => {
      console.log(name);
      if (process.env.VEIL_PREVIEWS === '1') await p.screenshot({ path: 'backups/' + name + '34.png' });
    };
    await b.locator('#btnChat').tap();
    await b.locator('#chatText').fill('主岛消息');
    await b.locator('#chatForm button').tap();
    await a.locator('#chatFeed').filter({ hasText: '主岛消息' }).waitFor();
    await a.locator('#btnChat').click();
    await a.locator('#chatLog').filter({ hasText: '蓝莓' }).waitFor();
    await a.locator('#closeChat').click();
    await b.locator('#attackMode').tap();
    await shot(b, 'modes');
    await b.locator('.attackPicker>button').filter({ hasText: '组队攻击' }).tap();
    await b.waitForSelector('#attackMode[data-mode=team]');
    assert.equal(await b.locator('#attackMode span').textContent(), '队外');
    await a.locator('#btnSquad').click();
    await a.locator('.squadPanel button').filter({ hasText: '邀请 蓝莓' }).click();
    await b.locator('.squadInvite strong').filter({ hasText: '月光魔术师' }).waitFor();
    await shot(b, 'invite');
    await b.locator('.squadInvite button').last().tap();
    await a.locator('.squadPanel header').filter({ hasText: '2/5' }).waitFor();
    await a.locator('.squadPanel header button').click();
    await b.locator('#btnSquad').tap();
    await b.locator('.squadPanel header').filter({ hasText: '2/5' }).waitFor();
    await a.locator('#interactPrompt').filter({ hasText: '进入魔术秘境' }).click();
    await a.locator('[data-f=old]').click();
    await a.locator('#encore [data-do=team]').waitFor();
    await shot(a, 'entry');
    await a.locator('#encore [data-do=team]').click();
    for (const p of [a, b]) {
      await p.waitForSelector('body.inEncore #actHud:not([hidden])');
      assert.equal(await p.locator('dialog[open]').count(), 0);
      assert.match(await p.locator('#actHud small').textContent(), /月光魔术师.*蓝莓/);
    }
    await shot(b, 'party');
    assert.deepEqual(errors, []);
    console.log(
      'PASS attack picker, mobile invite, one-click dungeon, both clients in same run, team dialog closed'
    );
  } finally {
    await browser.close();
  }
});
