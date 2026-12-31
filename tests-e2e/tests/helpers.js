const base = require('@playwright/test');

const test = base.test.extend({
  // every test gets a fresh browser profile with the app loaded, offline from the internet
  app: async ({ page }, use) => {
    const errors = [], dialogs = [];
    await page.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { dialogs.push(d.message()); app.accept ? d.accept() : d.dismiss(); });
    const app = {
      page, errors, dialogs,
      accept: true,   // set false to press "Cancel" on confirm()
      async open() { await page.goto('/index.html'); await page.locator('html.lsx-ready').waitFor({ state: 'attached' }); },
      tab: name => page.evaluate(n => switchTab(n), name),
      list: key => page.evaluate(k => DB.get(k), key),
      obj: key => page.evaluate(k => DB.getObj(k), key),
      call: (fn, ...args) => page.evaluate(([f, a]) => window[f](...a), [fn, args]),
      today: () => page.evaluate(() => llYmd()),
      // fill fields by element id (works for input, textarea, select, checkbox)
      async fill(values) {
        for (const [id, v] of Object.entries(values)) {
          await page.evaluate(([id, v]) => {
            const el = document.getElementById(id);
            if (!el) throw new Error('No field #' + id);
            if (el.type === 'checkbox') el.checked = v; else el.value = v;
            if (el.tagName === 'SELECT' && el.value !== String(v)) throw new Error(`#${id} has no option "${v}"`);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }, [id, v]);
        }
      },
      // click the real Save button
      save: onclick => page.locator(`[onclick="${onclick}"]:visible`).first().click(),
    };
    await app.open();
    await use(app);
    base.expect(errors, 'uncaught JavaScript errors').toEqual([]);
  },
});
module.exports = { test, expect: base.expect };
