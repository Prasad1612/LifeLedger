const { test, expect } = require('../fixtures/app');

async function addTask(app, title, extra = {}) {
  await app.tab('daily');
  await app.call('openAddTask');
  await app.fill({ 't-title': title, ...extra });
  await app.save('saveTask()');
  return (await app.list('tasks')).find(t => t.title === title);
}

test.describe('Daily plans', () => {
  test('add, edit, complete, delete', async ({ app }) => {
    const t = await addTask(app, 'Read charts', { 't-priority': 'high' });
    expect(t).toMatchObject({ done: false, priority: 'high' });
    await app.call('openEditTask', t.id);
    await app.fill({ 't-title': 'Read weekly charts' });
    await app.save('saveTask()');
    expect((await app.list('tasks'))[0].title).toBe('Read weekly charts');
    await app.call('toggleTask', t.id);
    expect((await app.list('tasks'))[0].done).toBe(true);
    await app.call('deleteTask', t.id);
    expect(await app.list('tasks')).toHaveLength(0);
  });

  test('empty title is rejected', async ({ app }) => {
    await app.tab('daily');
    await app.call('openAddTask');
    await app.save('saveTask()');
    expect(app.dialogs).toContain('Title is required');
    expect(await app.list('tasks')).toHaveLength(0);
  });

  test('cancelling the delete keeps the task', async ({ app }) => {
    const t = await addTask(app, 'Keep me');
    app.accept = false;
    await app.call('deleteTask', t.id);
    expect(await app.list('tasks')).toHaveLength(1);
  });

  test('daily repeat saves the repeat rule', async ({ app }) => {
    const t = await addTask(app, 'Meditate', { 't-repeat': 'daily' });
    expect(t.repeat).toBe('daily');
  });

  test('bulk mark done and bulk delete overdue tasks', async ({ app }) => {
    await addTask(app, 'Old one', { 't-date': '2020-01-01' });
    await addTask(app, 'Old two', { 't-date': '2020-01-02' });
    await app.call('goToDailyTab', 'overdue');   // bulk actions only exist in this view
    await app.call('bulkSelectAllTasks');
    await app.call('bulkMarkDone');
    expect((await app.list('tasks')).every(t => t.done)).toBe(true);
    await app.call('bulkSelectAllTasks');
    await app.call('bulkDeleteTasks');
    expect(await app.list('tasks')).toHaveLength(0);
  });
});

test.describe('Goals', () => {
  test('add, progress, complete, duplicate, delete', async ({ app }) => {
    await app.tab('goals');
    await app.call('openAddGoal');
    await app.fill({ 'g-title': 'Run 10k', 'g-progress': '20' });
    await app.save('saveGoal()');
    const [g] = await app.list('goals');
    expect(g.progress).toBe(20);

    await app.call('openGoalProgressModal', g.id);
    await app.fill({ 'gp-progress': '100', 'gp-note': 'done' });
    await app.save('saveGoalProgress()');
    let [done] = await app.list('goals');
    expect(done).toMatchObject({ progress: 100, status: 'completed' });
    expect(done.progressHistory.at(-1).note).toBe('done');

    await app.call('duplicateGoal', g.id);
    const all = await app.list('goals');
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({ title: 'Run 10k (Copy)', progress: 0, status: 'active' });

    await app.call('deleteGoal', g.id);
    expect(await app.list('goals')).toHaveLength(1);
  });
});

test.describe('Habits', () => {
  test('add, edit, tick and untick a day, delete', async ({ app }) => {
    await app.tab('habits');
    await app.call('openAddHabit');
    await app.fill({ 'h-name': 'Walk', 'h-target': '5' });
    await app.save('saveHabit()');
    const [h] = await app.list('habits');
    expect(h.target).toBe(5);
    await app.call('openEditHabit', h.id);
    await app.fill({ 'h-name': 'Long walk' });
    await app.save('saveHabit()');
    const day = await app.today();
    await app.call('toggleHabitDay', h.id, day);
    expect((await app.list('habits'))[0]).toMatchObject({ name: 'Long walk', completions: { [day]: true } });
    await app.call('toggleHabitDay', h.id, day);
    expect((await app.list('habits'))[0].completions[day]).toBe(false);
    await app.call('deleteHabit', h.id);
    expect(await app.list('habits')).toHaveLength(0);
  });
});

test.describe('Diary', () => {
  test('text, headline, mood and special day are saved and survive reload', async ({ app }) => {
    await app.tab('diary');
    const right = app.page.locator('#dyRight');
    await right.locator('[data-title]').fill('Good day');
    await right.locator('.dy-edit[data-slot="morning"]').click();
    await app.page.keyboard.type('Woke early and planned.');
    await right.locator('.dy-mood').first().click();
    await right.locator('[data-act="star"]').click();
    const today = await app.today();
    const entry = async () => (await app.list('diary')).find(e => e.date === today);
    await expect.poll(async () => (await entry())?.morning).toContain('Woke early');
    await expect.poll(async () => (await entry())?.title).toBe('Good day');
    expect((await entry()).star).toBe(true);
    expect((await entry()).mood).toBeTruthy();
    await app.page.evaluate(() => LSX.flush());
    await app.open();
    expect((await entry()).title).toBe('Good day');
  });
});
