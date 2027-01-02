// One test per bug found in the chat code review. Each of these failed before its fix.
const { test, expect } = require('../fixtures/cloud-chat');

const SECRETS = ['SECRETSPEND', '98765', 'SECRETCAT'];
const seedMoney = p => p.evaluate(() => {
  DB.set('money', [{ id: 'm1', type: 'expense', amount: 98765, desc: 'SECRETSPEND', category: 'SECRETCAT', date: llYmd() }]);
});
const off = tab => ({ mcp: JSON.stringify({ tabs: { [tab]: false } }) });

for (const [name, tab, msg, route] of [
  ['deep analysis from the dashboard', 'dashboard', '/deep how am I doing overall?', 'mixed'],
  ['deep analysis on the Money tab', 'money', '/deep how can I improve this page?', 'mixed'],
  ['AI only on the Money tab', 'money', 'give me some advice on this', 'ai'],
]) test('unshared tab stays private: ' + name, async ({ chat, app }) => {
  await chat.start(route, { extra: off('money') });
  await seedMoney(app.page);
  await app.tab(tab);
  await chat.send(msg);
  expect(chat.calls.length).toBeGreaterThan(0);
  for (const s of SECRETS) expect(chat.sent()).not.toContain(s);
});

for (const call of ['CALL values {"entity":"money","field":"category"}', 'CALL summary {"tab":"dashboard"}', 'CALL gaps {"entity":"money"}'])
  test('unshared tab stays private from the tool: ' + call, async ({ chat, app }) => {
    await chat.start('ai', { extra: off('money') });
    await seedMoney(app.page);
    chat.reply = call;
    await chat.send('how are my habits going?');
    expect(chat.sent()).toContain('RESULT of ' + call.split(' ')[1]);      // the tool really ran
    for (const s of SECRETS) expect(chat.sent()).not.toContain(s);
  });

test('a shared tab is still sent to the model', async ({ chat, app }) => {
  await chat.start('mixed');
  await seedMoney(app.page);
  await app.tab('money');
  await chat.send('/deep how can I improve this page?');
  expect(chat.sent()).toContain('98765');
});

test('"remember" facts reach the model, unless memory is off', async ({ chat, app }) => {
  await chat.start('mixed');
  await chat.send('remember that my risk limit is ZEBRA42 per trade');
  await chat.send('what should my risk limit be per trade?');
  expect(chat.sent()).toContain('ZEBRA42');
  chat.calls.length = 0;
  await chat.send('/memory off');
  await chat.send('what should my risk limit be per trade now?');
  expect(chat.calls.length).toBeGreaterThan(0);
  expect(chat.sent()).not.toContain('ZEBRA42');
});

test('pinned facts reach the model on a short message', async ({ chat }) => {
  await chat.start('mixed');
  await chat.send('/pin my nickname is PINMARK77');
  await chat.send('hello there');
  expect(chat.sent()).toContain('PINMARK77');
});

// the same on a small on-device model, where short messages use a cut-down prompt
const local = require('../fixtures/local-chat');
local.test('pinned facts survive the short small-model prompt', async ({ chat }) => {
  await chat.open({ model: { rules: [] }, raw: { ll_ai_on: '1' } });
  await chat.send('/pin my nickname is PINMARK77');
  await chat.send('/gemma tell me a joke');
  local.expect((await chat.prompts()).join('\n')).toContain('PINMARK77');
});

test('"forget it" keeps saved facts, and forget matches whole words', async ({ chat, app }) => {
  await chat.start('mixed');
  await chat.send('remember that I trade with a limit order only');
  await chat.send('remember that my card bill is due on the 5th');
  await chat.send('forget it');
  const facts = () => app.page.evaluate(() => (JSON.parse(localStorage.getItem('ll_ai_ctxmem')).facts || []).map(f => f.t));
  expect(await facts()).toHaveLength(2);
  await chat.send('forget car');
  expect(await facts()).toHaveLength(2);
  await chat.send('forget card bill');
  expect(await facts()).toEqual(['I trade with a limit order only']);
});

test('summaries read the fields the app saves', async ({ chat, app }) => {
  await chat.start('rules', { model: false });
  await app.page.evaluate(() => {
    const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return llYmd(d); };
    DB.set('habits', [{ id: 'h1', name: 'walk', completions: { [day(0)]: true, [day(1)]: true, [day(2)]: true } }]);
    DB.set('diary', [{ id: 'd1', date: day(0), title: '', morning: '<div>MORNINGTEXT</div>', afternoon: '', evening: '', night: '' }]);
    DB.set('strengths', [{ id: 's1', type: 'strength', title: 'patient' }, { id: 's2', type: 'weakness', title: 'revenge trading' }]);
    DB.set('trades', [{ id: 'a', date: day(0), symbol: 'TCS', result: 'win', pnl: 100, mode: 'live' }, { id: 'b', date: day(0), symbol: 'INFY', result: 'win', pnl: 900, mode: 'paper' }]);
  });
  expect(await chat.send('summarize habits')).toContain('streak 3');
  expect(await chat.send('summarize diary')).toContain('MORNINGTEXT');
  expect(await chat.send('summarize strengths')).toContain('Strengths: 1. Weaknesses: 1.');
  expect(await chat.send('summarize trade journal')).toContain('Live 1 closed, P&L 100.00; Paper 1 closed, P&L 900.00');
});

test('a blocked Gemini reply says it was blocked', async ({ chat, app }) => {
  await chat.start('mixed');
  await app.page.route('https://generativelanguage.googleapis.com/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'text/event-stream', body: 'data: {"promptFeedback":{"blockReason":"SAFETY"}}\n\n' }));
  expect(await chat.send('what is a stop loss?')).toContain('Gemini blocked this one (SAFETY)');
});

test('remote MCP: an expired session is re-opened', async ({ chat, app }) => {
  let session = 'one', inits = 0;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'Mcp-Session-Id' };
  await app.page.route('https://mcp.example.test/**', r => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const b = q.postDataJSON(), sid = q.headers()['mcp-session-id'];
    if (b.method === 'initialize') { inits++; return r.fulfill({ headers: { ...cors, 'Mcp-Session-Id': session }, json: { jsonrpc: '2.0', id: b.id, result: {} } }); }
    if (sid !== session) return r.fulfill({ status: 404, headers: cors, body: 'session not found' });
    if (b.id === undefined) return r.fulfill({ status: 202, headers: cors });
    return r.fulfill({ headers: cors, json: { jsonrpc: '2.0', id: b.id, result: { contents: [{ text: 'RESOURCE-' + session }] } } });
  });
  await app.page.evaluate(() => localStorage.setItem('ll_mcp_srv', JSON.stringify([{ id: 'x1', name: 'demo', on: true, url: 'https://mcp.example.test/mcp', token: '', tools: [], prompts: [],
    resources: [{ uri: 'note://a', name: 'alpha', text: '', remote: true, on: true }] }])));
  await chat.start('mixed');
  expect(await chat.send('/res alpha')).toContain('RESOURCE-one');
  session = 'two';                                   // the server restarted
  expect(await chat.send('/res alpha')).toContain('RESOURCE-two');
  expect(inits).toBe(2);
});

test('"this page" means the open tab', async ({ chat, app }) => {
  await chat.start('mixed');
  await app.tab('money');
  await chat.send('/deep how do I use this page?');
  expect(chat.sent()).toContain('[Money');
  expect(chat.sent()).not.toContain('[Diary]');
});

for (const q of ['how are my habits going?', 'what is my spending looking like?'])
  test('a question about your data is not answered from the app manual: ' + q, async ({ chat }) => {
    await chat.start('ai');
    await chat.send(q);
    expect(chat.calls.length).toBeGreaterThan(0);
    expect(chat.sent()).not.toContain('Answer using ONLY the APP GUIDE');
  });

test('small-model trimming keeps your data and pinned facts', async () => {
  const src = require('fs').readFileSync(require('path').resolve(process.env.APP_DIR || `${__dirname}/../../..`, 'llai-engine.js'), 'utf8');
  const fit = new Function(src.slice(src.indexOf('function norm('), src.indexOf('const toChatML')) + '; return fit;')();
  const sys = 'PINNED: PINMARK\n' + 'rule '.repeat(450) + 'x'.repeat(700) + '\nTOOL RESULTS:\n[summary] DATAMARK';
  const out = fit([{ role: 'system', content: sys }, { role: 'user', content: 'how much did I spend?' }], 1024, 180)[0].content;
  expect(out).toContain('PINMARK');
  expect(out).toContain('DATAMARK');
  expect(out).toContain('how much did I spend?');
});
