// Real sentences. Add a line to EDITS when one of yours fails.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest, TASK, GOAL, MONEY } = require('../fixtures/local-chat');

const storage = { lifeos2_tasks: [TASK], lifeos2_goals: [GOAL] };
async function addByChat(chat, msg) { await chat.send(msg); await chat.send('yes'); }
// [sentence, data key, field, expected value] - add a line when a phrase fails for you
const EDITS = [
  ['edit task pay rent to priority high', 'tasks', 'priority', 'high'],
  ['priority of pay rent to low', 'tasks', 'priority', 'low'],
  ['change priority of pay rent to low', 'tasks', 'priority', 'low'],
  ['edit task pay rent date to tomorrow', 'tasks', 'date', '2027-01-01'],
  ['set pay rent time to 9 am', 'tasks', 'time', '09:00'],
  ['update task pay rent: time 6 pm', 'tasks', 'time', '18:00'],
  ['rename task pay rent to pay house rent', 'tasks', 'title', 'pay house rent'],
  ['rename task pay rent to time management', 'tasks', 'title', 'time management'],
  ['complete task pay rent', 'tasks', 'done', true],
  ['edit goal run a marathon target date 1 june', 'goals', 'deadline', '2027-06-01'],
  ['deadline of run a marathon to 1 june', 'goals', 'deadline', '2027-06-01'],
];
for (const [text, key, field, want] of EDITS) {
  localTest(`phrase: ${text}`, async ({ chat }) => {
    await chat.open({ storage });
    await chat.send(text);
    expect(await chat.approve(), 'approval card').toBe(true);
    const [row] = await chat.rows(key);
    expect(row[field]).toBe(want);
    if (field !== 'title') expect(row.title).toBe(key === 'tasks' ? TASK.title : GOAL.title);
  });
}

localTest('salary message is labelled salary', async ({ chat }) => {
  await chat.open();
  await chat.send('salary 50,000 received'); await chat.approve();
  const [row] = await chat.rows('money');
  expect([row.type, row.amount, row.desc]).toEqual(['income', 50000, 'salary']);
});

localTest('two tasks in one message need one approval', async ({ chat }) => {
  await chat.open();
  await chat.send('add task alpha; add task beta');
  expect(await chat.rows('tasks')).toHaveLength(0);
  expect(await chat.tap(/Yes|Approve|Save|Add/)).toBe(true);
  expect((await chat.rows('tasks')).map(t => t.title).sort()).toEqual(['alpha', 'beta']);
});

localTest('questions about the data are answered without a model', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [{ ...TASK, date: '2027-01-01' }] } });
  expect(await chat.send('show tasks for tomorrow')).toContain('pay rent');
});

cloudTest('edit flow: complete then reopen a task', async ({ app, chat }) => {
  await chat.start('rules');
  await addByChat(chat, 'add task call mom');
  await addByChat(chat, 'complete task call mom');
  expect((await app.list('tasks'))[0].done).toBe(true);
  await addByChat(chat, 'reopen task call mom');
  expect((await app.list('tasks'))[0].done).toBe(false);
});

cloudTest('two requests in one sentence are both prepared', async ({ chat }) => {
  await chat.start('rules');
  const reply = await chat.send('add task water plants, add habit stretch');
  expect(reply).toContain('2 requests');
});
