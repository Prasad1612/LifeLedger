// Shared chat fixture. The Gemini API is replaced by a scripted fake: no key, no model download, no internet.
const { test: appTest, expect } = require('./app');
const KEY = 'FAKE-KEY-123';

const test = appTest.extend({
  chat: async ({ app }, use) => {
    const p = app.page;
    const chat = {
      calls: [],                       // request bodies sent to the "model"
      reply: 'FAKE MODEL REPLY',       // set a string to control what the model says
      status: 200,                     // set 429 / 500 to simulate API failures
      log: p.locator('#llAiLog'),
      input: p.locator('#llAiTxt'),
      // route: 'rules' | 'mixed' | 'ai'. model: false = no model available at all
      async start(route = 'mixed', { model = true, extra = {} } = {}) {
        const ls = { on: '1', route, ...(model ? { prov: 'gemini', gkey: KEY } : {}), ...extra };
        await p.evaluate(ls => { for (const [k, v] of Object.entries(ls)) localStorage.setItem('ll_ai_' + k, v); }, ls);
        await app.open();
        await p.waitForFunction(() => window.LOG?.on ?? (typeof LOG !== 'undefined' && LOG.on));   // app finished starting
        await p.locator('#llAiPill').click();
        await expect(p.locator('#llAi')).toHaveClass(/open/);
      },
      // send a message the way a person does, wait until the chat stops changing, return only the new text
      async send(text) {
        const before = await p.locator('#llAiLog > *').count();
        await chat.input.fill(text);
        await chat.input.press('Enter');
        await chat.settle();
        return p.evaluate(n => [...document.querySelectorAll('#llAiLog > *')].slice(n).map(e => e.innerText).join('\n'), before);
      },
      async settle() {
        let last = '', same = 0;
        for (let i = 0; i < 100 && same < 4; i++) {
          await p.waitForTimeout(200);
          const now = await chat.log.innerHTML();
          same = now === last ? same + 1 : 0;
          last = now;
        }
      },
      // newest button with this label (approval cards)
      async press(label) { await chat.log.locator('button', { hasText: label }).last().click(); await chat.settle(); },
      // where did the newest reply come from: rule | sys | ai | chat ...
      source: () => p.evaluate(() => [...document.querySelectorAll('#llAiLog .llai-m.ai .llai-tag')].at(-1)?.classList[1]),
      sent: () => JSON.stringify(chat.calls),
    };
    await p.route('https://generativelanguage.googleapis.com/**', r => {
      chat.calls.push(r.request().postDataJSON());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (chat.status !== 200) return r.fulfill({ status: chat.status, headers: cors, json: { error: { message: 'simulated failure' } } });
      return r.fulfill({ status: 200, headers: cors, contentType: 'text/event-stream', body: 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: chat.reply }] } }] }) + '\n\n' });
    });
    await use(chat);
  },
});
module.exports = { test, expect, KEY };
