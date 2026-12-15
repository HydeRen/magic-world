/*
 * 法考小测测试（仅旺仔秋秋糖）：做错进伤心 -1%/s，答对解除；超时算错；别人不收题。
 * 需要测试服以短间隔启动：QUIZ_FIRST_MS=1500 QUIZ_TIME_MS=4000 QUIZ_WRONG_MS=3000 QUIZ_RIGHT_MS=3000
 *   QUIZ_DB=/tmp/opencode/quiz-test.db MAGIC_WS_URL=ws://127.0.0.1:8241/ws node tests/quiz.cjs
 */
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { createHash, randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const Database = require('better-sqlite3');

const URL = process.env.MAGIC_WS_URL || 'ws://127.0.0.1:8000/ws';
const DB_PATH = process.env.QUIZ_DB || '';
assert(/^\/tmp\/opencode\/quiz-[^/]+$/.test(DB_PATH), 'refusing non-test DB: ' + DB_PATH);
const TARGET_ID = 'e7f91303-f860-4f3d-9a72-6ce80455e847';
const ANS = { q1:0,q2:1,q3:1,q4:2,q5:0,q6:2,q7:1,q8:1,q9:1,q10:2,q11:1,q12:2,q13:2,q14:1,q15:1,q16:1,q17:1,q18:2,q19:0,q20:1 };

class Client {
  constructor(label, token, quizProtocol = 1) {
    this.label = label; this.token = token; this.quizProtocol = quizProtocol; this.messages = [];
  }
  async connect() {
    this.ws = new WebSocket(URL);
    this.ws.on('message', raw => this.messages.push(JSON.parse(raw)));
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.send({ type: 'hello', token: this.token, quizProtocol: this.quizProtocol });
    this.session = await this.waitFor(m => m.type === 'session', 'session');
    if (this.session.status === 'need_create') {
      this.send({ type: 'createCharacter', name: this.label, classId: 'card' });
      this.session = await this.waitFor(m => m.type === 'session' && m.status === 'alive', 'alive');
    }
    this.id = this.session.identityId;
    return this;
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  async waitFor(pred, label, timeout = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const hit = [...this.messages].reverse().find(m => { try { return pred(m); } catch { return false; } });
      if (hit) return hit;
      await delay(25);
    }
    throw new Error(this.label + ' timeout: ' + label);
  }
  clear() { this.messages.length = 0; }
  close() { try { this.ws.close(); } catch {} }
}
const comb = c => [...c.messages].reverse().find(m => m.type === 'combat')?.character;
const cnt = (c, pred) => c.messages.filter(pred).length;

(async () => {
  const token = 'quiz-t-' + randomUUID();
  const db = new Database(DB_PATH, { fileMustExist: true });
  db.prepare('INSERT INTO identities VALUES (?, ?, ?, ?, ?)').run(
    TARGET_ID, createHash('sha256').update(token).digest('hex'), randomUUID(), Date.now(), Date.now()
  );
  db.close();
  const legacy = await new Client('旺仔秋秋糖', token, 0).connect();
  await legacy.waitFor(m => m.type === 'notice' && m.text.includes('版本过旧'), 'old client update notice');
  await delay(1800);
  assert.equal(cnt(legacy, m => m.type === 'quizQuestion'), 0, 'old client is never locked by a quiz');
  legacy.close();
  const T = await new Client('旺仔秋秋糖', token).connect();
  const O = await new Client('旺仔秋秋糖', 'quiz-o-' + randomUUID()).connect();
  assert.equal(T.id, TARGET_ID);
  assert.notEqual(O.id, TARGET_ID);
  T.send({ type: 'move', x: -30, y: 0, z: 28, rot: 0, moving: false });
  O.send({ type: 'move', x: -24, y: 0, z: 28, rot: 0, moving: false });
  await delay(600);
  T.clear(); O.clear();

  // 1) 只有她收到题，别人没有；题目不带答案
  const q1 = await T.waitFor(m => m.type === 'quizQuestion', 'first question');
  assert.equal(q1.options.length, 4, 'four options');
  assert(!('answer' in q1), 'answer not leaked to client');
  await delay(800);
  assert.equal(cnt(O, m => m.type === 'quizQuestion'), 0, 'other player gets no quiz');
  console.log('OK 只有指定身份收到法考题，同名角色和旧版客户端不收题；题目不带答案');

  // 2) 答错 → 伤心 debuff，每秒掉血
  const wrongChoice = (ANS[q1.id] + 1) % 4;
  T.send({ type: 'quizAnswer', attemptId: q1.attemptId, choice: wrongChoice });
  const r1 = await T.waitFor(m => m.type === 'quizResult' && m.attemptId === q1.attemptId && m.correct === false, 'wrong result');
  assert.equal(r1.debuff, true, 'debuff on');
  const hp0 = comb(T)?.hp ?? 100;
  await delay(3200);
  const hp1 = comb(T)?.hp;
  assert(Number.isFinite(hp1) && hp1 <= hp0 - 2, 'hp dropping ~1%/s: ' + hp0 + ' -> ' + hp1);
  console.log('OK 答错进入伤心，每秒 -1% 生命（' + hp0 + ' -> ' + hp1 + '）');

  // 3) 30 秒间隔改短后出下一题，答对解除 debuff 且停止掉血
  await T.waitFor(() => cnt(T, m => m.type === 'quizQuestion') >= 2, 'second question', 15000);
  const q2 = [...T.messages].reverse().find(m => m.type === 'quizQuestion');
  assert.notEqual(q2.attemptId, q1.attemptId);
  T.send({ type: 'quizAnswer', attemptId: q1.attemptId, choice: ANS[q2.id] });
  await T.waitFor(() => cnt(T, m => m.type === 'quizResult' && m.attemptId === q1.attemptId) === 2, 'replayed result');
  assert.deepEqual(T.messages.filter(m => m.type === 'quizResult' && m.attemptId === q1.attemptId).at(-1), r1);
  T.send({ type: 'quizAnswer', attemptId: q2.attemptId, choice: ANS[q2.id] });
  const r2 = await T.waitFor(m => m.type === 'quizResult' && m.attemptId === q2.attemptId && m.correct === true, 'correct result');
  assert.equal(r2.debuff, false, 'debuff cleared');
  await delay(1200);
  const hpA = comb(T)?.hp;
  await delay(2200);
  const hpB = comb(T)?.hp;
  assert.equal(hpB, hpA, 'hp stable after correct: ' + hpA + ' -> ' + hpB);
  console.log('OK 重发只重放原回执，不影响下一题；答对解除伤心且停止掉血');

  // 4) 超时未答算错并重新进入伤心
  await T.waitFor(() => cnt(T, m => m.type === 'quizQuestion') >= 3, 'third question (timeout)', 20000);
  const q3 = [...T.messages].reverse().find(m => m.type === 'quizQuestion');
  const r3 = await T.waitFor(m => m.type === 'quizResult' && m.attemptId === q3.attemptId && m.timeout === true, 'timeout result', 12000);
  assert.equal(r3.correct, false, 'timeout counts wrong');
  assert.equal(r3.debuff, true, 'timeout triggers debuff');
  console.log('OK 超时未答按答错处理');

  T.close(); O.close();
  console.log('QUIZ_OK');
})().catch(err => { console.error(err); process.exit(1); });
