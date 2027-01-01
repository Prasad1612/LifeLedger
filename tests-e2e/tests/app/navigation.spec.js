const { test, expect } = require('../fixtures/app');

const PAGES = ['dashboard','analytics','goals','habits','daily','diary','marketplan','checklists','watchlist','styles','knowledge',
  'mktdash','mktdetails','sectordetails','stockdetails','trading','journal','money','psychology','motivation','learning','calendar',
  'strengths','stickynotes','log','settings'];

for (const name of PAGES) {
  test(`opens the ${name} page`, async ({ app }) => {
    await app.tab(name);
    await expect(app.page.locator(`#page-${name}`)).toHaveClass(/active/);
    await expect(app.page.locator('.page.active')).toHaveCount(1);
  });
}

test('tab bar click switches page', async ({ app }) => {
  await app.page.locator('#tab-goals').click();
  await expect(app.page.locator('#page-goals')).toHaveClass(/active/);
});
