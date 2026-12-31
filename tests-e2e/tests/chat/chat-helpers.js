// Fixture for the AI chat box. The model is a stand-in: nothing is downloaded and the internet is blocked.
const base = require('@playwright/test');

const NOW = new Date('2026-12-31T12:00:00');   // fixed clock, so "today" and "tomorrow" never change
const PLAIN = 'This is a test model answer that is long enough to be accepted by the app.';

const test = base.test.extend({
  chat: async ({ page }, use) => {
    const errors = [], dialogs = [];
    await page.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { dialogs.push(d.message()); chat.accept ? d.accept() : d.dismiss(); });

    const log = () => page.locator('#llAiLog .llai-m');
    const settle = async () => {                       // wait until the chat and the model calls stop changing
      let last = '', same = 0;
      for (let i = 0; i < 75 && same < 3; i++) {
        await page.waitForTimeout(200);
        const now = await page.evaluate(() => document.getElementById('llAiLog').innerText.length + ':' + (window.__prompts || []).length);
        same = now === last ? same + 1 : 0; last = now;
      }
    };
    const chat = {
      page, errors, dialogs, settle,
      accept: false,                                   // "Allow?" questions are refused unless a test says otherwise
      // storage: localStorage values to start with. model: false = no model; { rules: [[pattern, reply]] } = scripted model.
      async open({ storage = {}, raw = {}, model = false, classify = false } = {}) {
        await page.clock.setFixedTime(NOW);
        await page.addInitScript(({ storage, raw, model, PLAIN }) => {
          if (!sessionStorage.getItem('seeded')) {
            for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
            for (const [k, v] of Object.entries(raw)) localStorage.setItem(k, v);
            sessionStorage.setItem('seeded', '1');
          }
          window.__prompts = [];
          if (model) window.NativeLLM = { generate: prompt => {
            window.__prompts.push(prompt);
            const lastTurn = prompt.split('<start_of_turn>user').pop();
            const rule = (model.rules || []).find(([pattern]) => new RegExp(pattern, 'i').test(lastTurn));
            return rule ? rule[1] : PLAIN;
          } };
        }, { storage, raw, model, PLAIN });
        if (classify) await page.route('**/index.html', async route => {   // test-only hook into the question router
          const res = await route.fetch(), s = await res.text(), i = s.indexOf('function mcpClassify(');
          await route.fulfill({ response: res, body: s.slice(0, i) + 'window.__classify = q => mcpClassify(q);\n' + s.slice(i) });
        });
        await page.goto('/index.html');
        await page.locator('html.lsx-ready').waitFor({ state: 'attached' });
        await page.waitForTimeout(1500);
        await this.show();
      },
      async show() {
        if (!await page.locator('#llAiTxt').isVisible()) await page.evaluate(() => document.querySelector('#llAiPill, #llAiBtn, #llAiFab').click());
        await page.locator('#llAiTxt').waitFor();
      },
      // type a message, press send, return the text of every new reply
      async send(text) {
        const before = await log().count();
        await page.locator('#llAiTxt').fill(text);
        await page.locator('#llAiGo').click();
        await settle();
        return page.evaluate(n => [...document.querySelectorAll('#llAiLog .llai-m')].slice(n + 1).map(e => e.innerText.replace(/\s+/g, ' ')).join(' | '), before);
      },
      async tap(label) {                               // tap a button on the newest card
        const b = log().last().locator('button', { hasText: label });
        if (!await b.count()) return false;
        await b.last().click(); await settle(); return true;
      },
      approve() { return this.tap(/Yes|✅ Save/); },
      text: () => page.locator('#llAiLog').innerText(),
      rows: key => page.evaluate(k => k === 'lifeos_stickynotes' ? JSON.parse(localStorage.getItem(k) || '[]') : DB.get(k), key),
      prompts: () => page.evaluate(() => window.__prompts),
    };
    await use(chat);
    base.expect(errors, 'uncaught JavaScript errors').toEqual([]);
  },
});

const TASK = { id: 't1', title: 'pay rent', date: '2027-01-05', priority: 'medium', done: false, time: '' };
const GOAL = { id: 'g1', title: 'run a marathon', progress: 0, status: 'active' };
const MONEY = { id: 'm1', type: 'expense', amount: 900, desc: 'secretpetrol', category: 'transport', date: '2026-12-20' };

module.exports = { test, expect: base.expect, PLAIN, TASK, GOAL, MONEY };
