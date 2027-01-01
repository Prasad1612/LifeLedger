const { test, expect } = require('../fixtures/app');

async function addTrade(app, f) {
  await app.tab('journal');
  await app.call('openAddTrade');
  await app.fill(f);
  await app.save('saveTrade()');
}

test.describe('Trade journal', () => {
  for (const [dir, entry, exit, pnl] of [['long', '100', '110', 100], ['long', '100', '90', -100], ['short', '100', '90', 100], ['short', '100', '110', -100]]) {
    test(`P&L: ${dir} ${entry} -> ${exit} = ${pnl}`, async ({ app }) => {
      await addTrade(app, { 'tr-symbol': 'infy', 'tr-direction': dir, 'tr-entry': entry, 'tr-exit': exit, 'tr-qty': '10' });
      expect((await app.list('trades'))[0]).toMatchObject({ symbol: 'INFY', pnl });
    });
  }

  test('ongoing trade has no exit and zero P&L; then edit and delete', async ({ app }) => {
    await addTrade(app, { 'tr-symbol': 'TCS', 'tr-ongoing': true, 'tr-entry': '100', 'tr-qty': '1' });
    const [t] = await app.list('trades');
    expect(t).toMatchObject({ result: 'ongoing', exit: null, pnl: 0 });
    await app.call('openEditTrade', t.id);
    await app.fill({ 'tr-symbol': 'WIPRO' });
    await app.save('saveTrade()');
    expect((await app.list('trades'))[0].symbol).toBe('WIPRO');
    await app.call('deleteTrade', t.id);
    expect(await app.list('trades')).toHaveLength(0);
  });

  test('symbol is required', async ({ app }) => {
    await addTrade(app, {});
    expect(app.dialogs).toContain('Symbol is required');
  });
});

test.describe('Strategies and risk', () => {
  test('add, edit, follow, delete a strategy', async ({ app }) => {
    await app.tab('trading');
    await app.call('openAddStrategy');
    await app.fill({ 's-name': 'Breakout' });
    await app.save('saveStrategy()');
    const [s] = await app.list('strategies');
    await app.call('openEditStrategy', s.id);
    await app.fill({ 's-name': 'Breakout v2' });
    await app.save('saveStrategy()');
    await app.call('toggleStrategyFollow', s.id);
    const [after] = await app.list('strategies');
    expect(after.name).toBe('Breakout v2');
    expect(after.followDays[await app.today()]).toBe(true);
    await app.call('deleteStrategy', s.id);
    expect(await app.list('strategies')).toHaveLength(0);
  });

  test('risk settings and position size', async ({ app }) => {
    await app.tab('trading');
    await app.fill({ 'inp-capital': '100000', 'inp-risk': '1' });
    await app.save('saveRiskSettings()');
    expect(await app.obj('riskSettings')).toMatchObject({ capital: '100000', risk: '1' });
    await app.fill({ 'calc-entry': '100', 'calc-sl': '95', 'calc-target': '115' });
    await expect(app.page.locator('#calcResult')).toContainText('200');   // 1000 risk / 5 per share
    await app.fill({ 'calc-sl': '105' });
    await expect(app.page.locator('#calcResult')).toContainText('Stop Loss must be below');
  });
});

test.describe('Market plan', () => {
  test('add, edit, delete', async ({ app }) => {
    await app.tab('marketplan');
    await app.call('openAddMarketPlan');
    await app.fill({ 'mp-date': await app.today(), 'mp-bull': 'Above 100' });
    await app.save('saveMarketPlan()');
    const [p] = await app.list('marketPlans');
    expect(p.bull).toBe('Above 100');
    await app.call('openEditMarketPlan', p.id);
    await app.fill({ 'mp-lessons': 'Waited well' });
    await app.save('saveMarketPlan()');
    expect((await app.list('marketPlans'))[0].lessons).toBe('Waited well');
    await app.call('deleteMarketPlan', p.id);
    expect(await app.list('marketPlans')).toHaveLength(0);
  });
});

test.describe('Market hub', () => {
  test('checklist: add, tick item, add item, delete', async ({ app }) => {
    await app.tab('checklists');
    await app.call('openAddChecklist');
    await app.fill({ 'cl-title': 'Morning', 'cl-new-text': 'Check global cues' });
    await app.call('clAddTemp');
    await app.save('saveChecklist()');
    const get = async () => (await app.list('checklists')).find(c => c.title === 'Morning');
    const c = await get();
    expect(c.items).toHaveLength(1);
    await app.call('clToggle', c.id, c.items[0].id);
    expect((await get()).items[0].done).toBe(true);
    await app.fill({ [`cl-ax-${c.id}`]: 'Mark levels' });
    await app.call('clAddItem', c.id);
    expect((await get()).items).toHaveLength(2);
    await app.call('deleteChecklist', c.id);
    expect(await get()).toBeUndefined();
  });

  test('watchlist: add, duplicate blocked, edit, delete', async ({ app }) => {
    await app.tab('watchlist');
    const add = async () => { await app.call('openAddWatch'); await app.fill({ 'wl-symbol': 'reliance', 'wl-reason': 'breakout' }); await app.save('saveWatch(false)'); };
    await add();
    await add();
    expect(app.dialogs.join()).toContain('is already in the daily watchlist');
    const list = await app.list('watchlist');
    expect(list).toHaveLength(1);
    expect(list[0].symbol).toBe('RELIANCE');
    await app.page.evaluate(() => closeModal('wlModal'));
    await app.call('openEditWatch', list[0].id);
    await app.fill({ 'wl-reason': 'volume' });
    await app.save('saveWatch(false)');
    expect((await app.list('watchlist'))[0].reason).toBe('volume');
    await app.call('deleteWatch', list[0].id);
    expect(await app.list('watchlist')).toHaveLength(0);
  });

  test('trading style: add, edit, delete', async ({ app }) => {
    await app.tab('styles');
    await app.call('openAddStyle');
    await app.fill({ 'ts-name': 'ORB' });
    await app.save('saveStyle()');
    const [s] = await app.list('tradeStyles');
    await app.call('openEditStyle', s.id);
    await app.fill({ 'ts-plan': 'First 15 minutes' });
    await app.save('saveStyle()');
    expect((await app.list('tradeStyles'))[0].plan).toBe('First 15 minutes');
    await app.call('deleteStyle', s.id);
    expect(await app.list('tradeStyles')).toHaveLength(0);
  });

  test('knowledge: add, review, delete', async ({ app }) => {
    await app.tab('knowledge');
    await app.call('openAddKnowledge');
    await app.fill({ 'mk-topic': 'Stop hunts', 'mk-tags': 'liquidity, algo' });
    await app.save('saveKnowledge()');
    const [k] = await app.list('mktKnowledge');
    expect(k.tags).toHaveLength(2);
    await app.call('mkReviewed', k.id);
    const [r] = await app.list('mktKnowledge');
    expect(r.reviews).toBe(1);
    expect(r.nextReview > await app.today()).toBe(true);
    await app.call('deleteKnowledge', k.id);
    expect(await app.list('mktKnowledge')).toHaveLength(0);
  });
});
