const { test, expect } = require('../fixtures/app');

test.describe('Money', () => {
  for (const type of ['income', 'expense']) {
    test(`add, edit, delete ${type}`, async ({ app }) => {
      await app.tab('money');
      await app.call('openAddMoney', type);
      await app.fill({ 'm-desc': 'Item', 'm-amount': '250.5' });
      await app.save('saveMoney()');
      const [m] = await app.list('money');
      expect(m).toMatchObject({ type, amount: 250.5 });
      await app.call('openEditMoney', m.id);
      await app.fill({ 'm-amount': '300' });
      await app.save('saveMoney()');
      expect((await app.list('money'))[0].amount).toBe(300);
      await app.call('deleteMoney', m.id);
      expect(await app.list('money')).toHaveLength(0);
    });
  }
  for (const amount of ['0', '-5', '']) {
    test(`rejects amount "${amount}"`, async ({ app }) => {
      await app.tab('money');
      await app.call('openAddMoney', 'expense');
      await app.fill({ 'm-desc': 'Bad', 'm-amount': amount });
      await app.save('saveMoney()');
      expect(await app.list('money')).toHaveLength(0);
    });
  }
});

// psychology rules, learning, strengths share the same add/edit/delete shape
const CRUD = [
  { name: 'Psychology rule', tab: 'psychology', key: 'reminders', open: 'openAddReminder', edit: 'openEditReminder', del: 'deleteReminder', save: 'saveReminder()', field: 'r-text', prop: 'text' },
  { name: 'Learning', tab: 'learning', key: 'learnings', open: 'openAddLearning', edit: 'openEditLearning', del: 'deleteLearning', save: 'saveLearning()', field: 'l-title', prop: 'title' },
  { name: 'Strength', tab: 'strengths', key: 'strengths', open: 'openAddSW', edit: 'openEditSW', del: 'deleteSW', save: 'saveSW()', field: 'sw-title', prop: 'title' },
];
for (const c of CRUD) {
  test(`${c.name}: add, edit, delete`, async ({ app }) => {
    await app.tab(c.tab);
    const before = (await app.list(c.key)).length;   // the app seeds some defaults
    await app.call(c.open);
    await app.fill({ [c.field]: 'First version' });
    await app.save(c.save);
    const item = (await app.list(c.key)).find(x => x[c.prop] === 'First version');
    expect(item).toBeTruthy();
    await app.call(c.edit, item.id);
    await app.fill({ [c.field]: 'Second version' });
    await app.save(c.save);
    expect((await app.list(c.key)).find(x => x.id === item.id)[c.prop]).toBe('Second version');
    await app.call(c.del, item.id);
    expect(await app.list(c.key)).toHaveLength(before);
  });
}

test('motivation quote: add, edit, delete', async ({ app }) => {
  await app.tab('motivation');
  await app.fill({ 'set-new-motivation': 'Stay patient' });
  await app.call('saveMotivationQuote');
  const q = (await app.list('motivationQuotes')).find(x => x.text === 'Stay patient');
  await app.call('editMotivationQuote', q.id);
  await app.fill({ 'set-new-motivation': 'Stay very patient' });
  await app.call('saveMotivationQuote');
  expect((await app.list('motivationQuotes')).find(x => x.id === q.id).text).toBe('Stay very patient');
  await app.call('deleteMotivationQuote', q.id);
  expect((await app.list('motivationQuotes')).some(x => x.id === q.id)).toBe(false);
});

test('sticky notes: add, type, delete', async ({ app }) => {
  await app.tab('stickynotes');
  const notes = () => app.page.evaluate(() => getStickyNotes());
  const before = (await notes()).length;
  await app.call('addStickyNote');
  const [n] = await notes();
  await app.page.locator(`.sticky-note[data-id="${n.id}"] .sticky-note-title`).fill('Idea');
  await expect.poll(async () => (await notes())[0].title).toBe('Idea');
  await app.call('deleteStickyNote', n.id);
  expect(await notes()).toHaveLength(before);
});

test('global search finds a saved task', async ({ app }) => {
  await app.page.evaluate(() => DB.push('tasks', { id: 'x1', title: 'Zebra audit', date: llYmd(), type: 'task', done: false }));
  await app.page.locator('#globalSearch').evaluate(el => { el.value = 'zebra'; handleSearch(el.value); });
  await expect(app.page.locator('#searchResults')).toContainText('Zebra audit');
});

test.describe('Settings, backup, wipe', () => {
  test('profile', async ({ app }) => {
    await app.tab('settings');
    await app.fill({ 'set-name': 'Asha', 'set-currency': '$' });
    await app.save('saveProfile()');
    expect(await app.obj('profile')).toEqual({ name: 'Asha', currency: '$' });
  });

  test('theme toggles and persists', async ({ app }) => {
    const theme = () => app.page.evaluate(() => localStorage.getItem('lifeos_theme') || 'dark');
    await app.call('toggleTheme');
    expect(await theme()).toBe('light');
    await app.open();
    expect(await theme()).toBe('light');
  });

  test('live / paper mode toggles', async ({ app }) => {
    await app.call('toggleGlobalTradingMode');
    expect(await app.page.evaluate(() => getGlobalTradingMode())).toBe('paper');
  });

  test('backup download then restore', async ({ app }) => {
    await app.page.evaluate(() => DB.push('tasks', { id: 'b1', title: 'In backup', date: llYmd(), type: 'task', done: false }));
    await app.tab('settings');
    await app.call('openBackupModal');
    const [dl] = await Promise.all([app.page.waitForEvent('download'), app.call('runBackupExport')]);
    const file = await dl.path();
    await app.page.evaluate(() => DB.set('tasks', []));
    const reload = app.page.waitForEvent('load');
    await app.page.locator('#importFile').setInputFiles(file);
    await reload;
    await app.page.locator('html.lsx-ready').waitFor({ state: 'attached' });
    expect((await app.list('tasks')).map(t => t.title)).toContain('In backup');
  });

  test('invalid backup file is refused', async ({ app }) => {
    await app.tab('settings');
    await app.page.locator('#importFile').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
    await expect.poll(() => app.dialogs.join()).toContain('Invalid backup file');
  });

  test('wipe removes local data; cancel keeps it', async ({ app }) => {
    await app.page.evaluate(() => DB.push('tasks', { id: 'w1', title: 'Wipe me', date: llYmd(), type: 'task', done: false }));
    app.accept = false;
    await app.call('wipeLocalData');
    expect(await app.list('tasks')).toHaveLength(1);
    app.accept = true;
    const reload = app.page.waitForEvent('load');
    await app.call('wipeLocalData');
    await reload;
    await app.page.locator('html.lsx-ready').waitFor({ state: 'attached' });
    expect((await app.list('tasks')).some(t => t.id === 'w1')).toBe(false);
  });
});

test('actions show up in the activity log', async ({ app }) => {
  await app.page.waitForFunction(() => LOG.on);   // the app ignores changes during its first 2.5 s
  await app.tab('habits');
  await app.call('openAddHabit');
  await app.fill({ 'h-name': 'Logged habit' });
  await app.save('saveHabit()');
  await app.tab('log');
  await expect(app.page.locator('#page-log')).toContainText('Logged habit');
});
