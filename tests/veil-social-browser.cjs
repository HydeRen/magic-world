'use strict';
const assert = require('node:assert/strict'),
  DB = require('better-sqlite3');
const { run, start, stop, db, join, base } = require('./local-world.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
run(async () => {
  await start();
  await join('stage', 'social-mobile');
  await join('card', 'social-friend');
  await stop();
  const d = new DB(db);
  d.prepare(
    "update characters set x=44,z=case when class_id='stage' then 6 else -1 end,room='veil',hall=1,level=10,hp=150,shield_until=0,name=case when class_id='stage' then '小月' else '阿星' end"
  ).run();
  d.close();
  await start();
  const peer = await join('card', 'social-friend');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    page.on('dialog', (d) => {
      errors.push(d.message());
      d.dismiss();
    });
    page.setDefaultTimeout(18000);
    const shot = async (name) => {
      if (process.env.VEIL_PREVIEWS === '1') await page.screenshot({ path: 'backups/' + name + '35.png' });
    };
    const tap = (s) => page.locator(s).tap();
    await page.addInitScript(() => localStorage.setItem('mw_device_token_v1', 'social-mobile'));
    await page.goto('http://' + base + '/veil.html');
    await page.locator('#hudName').filter({ hasText: '小月' }).waitFor();
    peer.send({ type: 'chat', text: '你好，一起去打怪吗？' });
    await page.locator('#btnChat.unread').waitFor();
    await page.locator('.speech').filter({ hasText: '你好' }).waitFor();
    await tap('#btnChat');
    await page.locator('#chatLog').filter({ hasText: '阿星' }).waitFor();
    await shot('chat');
    await tap('#friendsTab');
    await page.locator('#people').filter({ hasText: '幻术大陆' }).waitFor();
    await tap('[data-tab=voicePane]');
    await page.locator('#voice').waitFor();
    await tap('#chatBox [data-tab=""]');
    await page.getByRole('button', { name: '一起打怪', exact: true }).tap();
    await peer.take('chat', (m) => m.kind === 'quick' && m.text === '一起打怪');
    await page.waitForSelector('#chatBox', { state: 'hidden' });
    await tap('#menuButton');
    await page.locator('#whoName').filter({ hasText: '小月' }).waitFor();
    await shot('profile');
    await tap('#hideRegalia');
    await page.selectOption('#quality', 'high');
    await tap('#closeProfile');
    await tap('#btnQuestLog');
    await page.locator('#questLog progress').waitFor();
    await shot('quest');
    await tap('#closeQuestLog');
    await tap('#attackMode');
    await shot('mode');
    await page.locator('.attackPicker>button').filter({ hasText: '组队攻击' }).tap();
    await page.waitForSelector('#attackMode[data-mode=team]');
    await page.locator('#tfName').filter({ hasText: '阿星' }).waitFor();
    await shot('aim');
    await page.keyboard.press('f');
    await peer.take('veilFx', (m) => m.tag === 'basic' && m.id === peer.id && m.n > 0);
    await tap('#attackMode');
    await page.locator('.attackPicker>button').filter({ hasText: '和平攻击' }).tap();
    await page.waitForSelector('#attackMode[data-mode=peace]');
    await page.locator('#targetFrame').filter({ hasText: '阿星' }).waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(
      'PASS mobile common chat, quick chat, voice panel, friends, profile, journal, player lock and PvP, peace unlock'
    );
  } finally {
    await browser.close();
  }
});
