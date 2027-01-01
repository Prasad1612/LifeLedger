// Nothing is saved or removed without approval, and changes can be undone.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest, TASK, GOAL, MONEY } = require('../fixtures/local-chat');

const storage = { lifeos2_tasks: [TASK], lifeos2_goals: [GOAL] };

async function addByChat(chat, msg) { await chat.send(msg); await chat.send('yes'); }
const notes = app => app.page.evaluate(() => getStickyNotes());
const CREATE = [
  ['add task call mom', app => app.list('tasks'), 'call mom'],
  ['add habit walk', app => app.list('habits'), 'walk'],
  ['add goal read 12 books by 31 December', app => app.list('goals'), 'read 12 books'],
  ['spent 250 on lunch', app => app.list('money'), 'lunch'],
  ['earned 5000 salary', app => app.list('money'), 'salary'],
  ['note: buy milk', notes, 'buy milk'],
  ['add learning: gap fill rules', app => app.list('learnings'), 'gap fill'],
  ['add RELIANCE to watchlist because breakout', app => app.list('watchlist'), 'RELIANCE'],
  ['create checklist Morning: wake up, walk, plan', app => app.list('checklists'), 'Morning'],
];
cloudTest('delete waits for approval: No keeps it, Yes removes it', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.send('add task call mom'); await chat.send('yes');
  await chat.send('delete task call mom');
  expect(await app.list('tasks')).toHaveLength(1);
  await chat.send('no');
  expect(await app.list('tasks')).toHaveLength(1);
  await chat.send('delete task call mom'); await chat.send('yes');
  expect(await app.list('tasks')).toHaveLength(0);
});

for (const [msg, read, needle] of CREATE) {
  cloudTest(`"${msg}": saved only after Yes`, async ({ app, chat }) => {
    await chat.start('rules');
    const has = async () => JSON.stringify(await read(app)).includes(needle);
    const before = await read(app);
    await chat.send(msg);
    expect(await has()).toBe(false);
    await chat.send('no');
    expect(await read(app)).toEqual(before);
    await chat.send(msg);
    await chat.send('yes');
    await expect.poll(has).toBe(true);
  });
}

cloudTest('a stray "yes" does nothing', async ({ chat }) => {
  await chat.start('rules');
  expect(await chat.send('yes')).toContain('Nothing is waiting');
});

cloudTest('AI only mode asks for approval before saving anything', async ({ app, chat }) => {
  await chat.start('ai');
  chat.reply = '{"action":"add","entity":"task","fields":{"title":"gym"}}';
  await chat.send('add task gym 6 am');
  await expect(chat.log.getByRole('button', { name: /Save|Yes|Approve/ }).last()).toBeVisible();
  expect(await app.list('tasks')).toHaveLength(0);
});

cloudTest('undo reverses the last change', async ({ app, chat }) => {
  await chat.start('rules');
  await addByChat(chat, 'add task call mom');
  await chat.send('undo');
  expect(await app.list('tasks')).toHaveLength(0);
});

localTest('undo brings a deleted task back', async ({ chat }) => {
  await chat.open({ storage });
  await chat.send('delete task pay rent'); await chat.approve();
  expect(await chat.rows('tasks')).toHaveLength(0);
  await chat.send('undo');
  expect((await chat.rows('tasks'))[0].title).toBe('pay rent');
});

localTest('delete all is refused', async ({ chat }) => {
  await chat.open({ storage });
  expect(await chat.send('delete all tasks')).toMatch(/one task at a time/i);
  expect(await chat.rows('tasks')).toHaveLength(1);
});

localTest('unknown record offers choices and changes nothing', async ({ chat }) => {
  await chat.open({ storage });
  expect(await chat.send('delete task zzznothing')).toMatch(/couldn't find|could not find/i);
  expect(await chat.rows('tasks')).toHaveLength(1);
});
