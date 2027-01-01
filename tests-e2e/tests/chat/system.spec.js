// Chat, app screens, storage and memory working together.
const fs = require('fs'), path = require('path');
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest, TASK, GOAL, MONEY } = require('../fixtures/local-chat');

cloudTest('chat-created data shows on its tab and survives a reload', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.send('add habit evening walk');
  await chat.send('yes');
  await chat.send('open habits tab');
  await expect(app.page.locator('#page-habits')).toContainText('evening walk');
  await app.page.evaluate(() => LSX.flush());
  await app.open();
  expect(JSON.stringify(await app.list('habits'))).toContain('evening walk');
});

cloudTest('data added on screen is found by chat', async ({ app, chat }) => {
  await chat.start('rules');
  await app.page.evaluate(() => DB.push('tasks', { id: 'sys1', title: 'Prepare report', date: llYmd(), type: 'task', done: false }));
  expect(await chat.send('today plan')).toContain('Prepare report');
});

cloudTest('full day: task, expense, habit, then complete the task', async ({ app, chat }) => {
  await chat.start('rules');
  for (const m of ['add task review charts', 'spent 100 on tea', 'add habit read', 'tick habit read', 'complete task review charts']) {
    await chat.send(m);
    await chat.send('yes');
  }
  expect((await app.list('tasks'))[0].done).toBe(true);
  expect((await app.list('money'))[0].amount).toBe(100);
  expect((await app.list('habits'))[0].completions[await app.today()]).toBe(true);
});

cloudTest('chosen mode is kept after reload', async ({ app, chat }) => {
  await chat.start('rules');
  await app.page.locator('#llAiRt').click();
  const route = () => app.page.evaluate(() => localStorage.getItem('ll_ai_route'));
  const chosen = await route();
  await app.open();
  expect(await route()).toBe(chosen);
});

localTest('memory: remember, recall, forget, survives reload', async ({ chat }) => {
  await chat.open();
  await chat.send('remember that I trade only after 10 am');
  await chat.page.reload();
  await chat.page.locator('html.lsx-ready').waitFor({ state: 'attached' });
  await chat.page.waitForTimeout(1500); await chat.show();
  expect(await chat.send('what do you remember')).toContain('10 am');
  await chat.send('forget everything');
  expect(await chat.send('what do you remember')).not.toContain('10 am');
});

localTest('long chats are trimmed without breaking the user / AI order', async () => {
  const s = fs.readFileSync(path.resolve(process.env.APP_DIR || path.join(__dirname, '..', '..', '..'), 'index.html'), 'utf8');
  const from = s.indexOf('const KW_STOP'), fn = s.indexOf('function optimizeContext', from);
  const end = s.indexOf('}', s.indexOf('return packed;', fn)) + 1;
  const budget = { turns: 4, chars: 280, window: 1200, keepFull: 2, sumN: 3, kwU: 4, kwA: 5 };
  const trim = new Function('chatBudget', s.slice(from, end) + '; return optimizeContext;')(() => budget);
  let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
  for (let run = 0; run < 2000; run++) {
    const list = [];
    for (let i = 1 + rnd(12); i > 0; i--) list.push({ role: 'user', content: 'u'.repeat(1 + rnd(600)) }, { role: 'assistant', content: 'a'.repeat(1 + rnd(600)) });
    const roles = trim(list).map(m => m.role);
    expect(roles).toEqual(roles.map((_, i) => (i % 2 ? 'assistant' : 'user')));
  }
});
