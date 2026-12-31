// Real sentences, approval, cancel, undo, several requests at once.
const { test, expect, TASK, GOAL } = require('./chat-helpers');
const storage = { lifeos2_tasks: [TASK], lifeos2_goals: [GOAL] };

// [sentence, data key, field, expected value] - add a line when a phrase fails for you
const EDITS = [
  ['edit task pay rent to priority high', 'tasks', 'priority', 'high'],
  ['change priority of pay rent to low', 'tasks', 'priority', 'low'],
  ['edit task pay rent date to tomorrow', 'tasks', 'date', '2027-01-01'],
  ['set pay rent time to 9 am', 'tasks', 'time', '09:00'],
  ['update task pay rent: time 6 pm', 'tasks', 'time', '18:00'],
  ['rename task pay rent to pay house rent', 'tasks', 'title', 'pay house rent'],
  ['rename task pay rent to time management', 'tasks', 'title', 'time management'],
  ['complete task pay rent', 'tasks', 'done', true],
  ['edit goal run a marathon target date 1 june', 'goals', 'deadline', '2027-06-01'],
];
for (const [text, key, field, want] of EDITS) {
  test(`phrase: ${text}`, async ({ chat }) => {
    await chat.open({ storage });
    await chat.send(text);
    expect(await chat.approve(), 'approval card').toBe(true);
    const [row] = await chat.rows(key);
    expect(row[field]).toBe(want);
    if (field !== 'title') expect(row.title).toBe(key === 'tasks' ? TASK.title : GOAL.title);
  });
}

test('salary message is labelled salary', async ({ chat }) => {
  await chat.open();
  await chat.send('salary 50,000 received'); await chat.approve();
  const [row] = await chat.rows('money');
  expect([row.type, row.amount, row.desc]).toEqual(['income', 50000, 'salary']);
});

test('nothing changes before approval, and No keeps the data', async ({ chat }) => {
  await chat.open({ storage });
  await chat.send('delete task pay rent');
  expect(await chat.rows('tasks')).toHaveLength(1);
  await chat.tap(/No/);
  expect(await chat.rows('tasks')).toHaveLength(1);
});

test('undo brings a deleted task back', async ({ chat }) => {
  await chat.open({ storage });
  await chat.send('delete task pay rent'); await chat.approve();
  expect(await chat.rows('tasks')).toHaveLength(0);
  await chat.send('undo');
  expect((await chat.rows('tasks'))[0].title).toBe('pay rent');
});

test('delete all is refused', async ({ chat }) => {
  await chat.open({ storage });
  expect(await chat.send('delete all tasks')).toMatch(/one task at a time/i);
  expect(await chat.rows('tasks')).toHaveLength(1);
});

test('unknown record offers choices and changes nothing', async ({ chat }) => {
  await chat.open({ storage });
  expect(await chat.send('delete task zzznothing')).toMatch(/couldn't find|could not find/i);
  expect(await chat.rows('tasks')).toHaveLength(1);
});

test('two tasks in one message need one approval', async ({ chat }) => {
  await chat.open();
  await chat.send('add task alpha; add task beta');
  expect(await chat.rows('tasks')).toHaveLength(0);
  expect(await chat.tap(/Yes|Approve|Save|Add/)).toBe(true);
  expect((await chat.rows('tasks')).map(t => t.title).sort()).toEqual(['alpha', 'beta']);
});

test('questions about the data are answered without a model', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [{ ...TASK, date: '2027-01-01' }] } });
  expect(await chat.send('show tasks for tomorrow')).toContain('pay rent');
});
