// The chat box as a whole: commands, memory, reload, long chats, cloud model.
const fs = require('fs'), path = require('path');
const { test, expect } = require('./chat-helpers');

test('opens with the input and send button', async ({ chat }) => {
  await chat.open();
  await expect(chat.page.locator('#llAiTxt')).toBeVisible();
  await expect(chat.page.locator('#llAiGo')).toBeVisible();
});

test('empty message does nothing', async ({ chat }) => {
  await chat.open();
  const before = await chat.page.locator('#llAiLog .llai-m').count();
  await chat.page.locator('#llAiGo').click();
  expect(await chat.page.locator('#llAiLog .llai-m').count()).toBe(before);
});

for (const command of ['/help', '/', '/mcp', '/skills', '/memory', '/history', '/saved', '/tasks', '/roles', '/agents', '/agent', '/brain', '/notify', '/think', '/fast', '/auto', '/view', '/stop', 'help', 'check']) {
  test(`command ${command} runs without errors`, async ({ chat }) => {
    await chat.open();
    await chat.send(command);                          // the fixture fails on any JavaScript error
  });
}

test('/clear empties the chat', async ({ chat }) => {
  await chat.open();
  await chat.send('show my pending tasks');
  await chat.send('/clear');
  await expect(chat.page.locator('#llAiLog .llai-m')).toHaveCount(0);
});

test('memory: remember, recall, forget, survives reload', async ({ chat }) => {
  await chat.open();
  await chat.send('remember that I trade only after 10 am');
  await chat.page.reload();
  await chat.page.locator('html.lsx-ready').waitFor({ state: 'attached' });
  await chat.page.waitForTimeout(1500); await chat.show();
  expect(await chat.send('what do you remember')).toContain('10 am');
  await chat.send('forget everything');
  expect(await chat.send('what do you remember')).not.toContain('10 am');
});

test('long chats are trimmed without breaking the user / AI order', async () => {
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

test('Gemini: the key goes in a header, not in the address or the message', async ({ chat }) => {
  const key = 'AIzaSyTESTKEY000000000000000000', seen = [];
  await chat.page.route('https://generativelanguage.googleapis.com/**', r => {
    seen.push({ url: r.request().url(), header: r.request().headers()['x-goog-api-key'], body: r.request().postData() || '' });
    r.fulfill({ contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: 'data: {"candidates":[{"content":{"parts":[{"text":"A stop loss is an order that limits how much one trade can lose."}]}}]}\n\n' });
  });
  await chat.open({ raw: { ll_ai_prov: 'gemini', ll_ai_gkey: key } });
  await chat.send('what is a stop loss?');
  expect(await chat.text()).toContain('limits how much one trade can lose');
  expect(seen.length).toBeGreaterThan(0);
  for (const r of seen) { expect(r.header).toBe(key); expect(r.url).not.toContain(key); expect(r.body).not.toContain(key); }
});
