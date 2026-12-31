// The agent loop with a scripted model: what it receives, what it may do.
const { test, expect, TASK, MONEY } = require('./chat-helpers');

test('a general question takes one model call and carries no personal data', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_money: [MONEY] } });
  await chat.send('what is a stop loss?');
  const prompts = await chat.prompts();
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).not.toContain('secretpetrol');
});

test('a spending question carries the money data', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_money: [MONEY] } });
  await chat.send('why am I spending so much money lately?');
  expect((await chat.prompts()).join('\n')).toContain('secretpetrol');
});

test('the model can read with a tool and gets the result back', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [TASK] }, model: { rules: [['RESULT of', 'Your next task is paying the rent in January, so plan for it early.'], ['.', 'CALL records {"entity":"task"}']] } });
  await chat.send('what should I focus on for my tasks this week?');
  expect((await chat.prompts()).some(p => p.includes('pay rent'))).toBe(true);
});

test('the model cannot change data by itself', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [TASK] }, model: { rules: [['.', 'CALL delete {"entity":"task","name":"pay rent"}']] } });
  await chat.send('how are my tasks looking?');
  expect(await chat.rows('tasks')).toHaveLength(1);
});

test('a model that keeps calling tools is stopped', async ({ chat }) => {
  await chat.open({ model: { rules: [['.', 'CALL nothing_like_this {}']] } });
  await chat.send('how are my habits going?');
  expect((await chat.prompts()).length).toBeLessThan(12);
});

test('an empty model answer shows a message and the chat keeps working', async ({ chat }) => {
  await chat.open({ model: { rules: [['.', '']] } });
  await chat.send('what is a stop loss?');
  await chat.send('add task still works'); await chat.approve();
  expect(await chat.rows('tasks')).toHaveLength(1);
});

test('a "what should I focus on" question uses the data, not the how-to text', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_tasks: [TASK] } });
  const reply = await chat.send('what should I focus on for my tasks this week?');
  expect(reply).not.toContain('+ Add Task adds a task');
  expect((await chat.prompts()).length).toBeGreaterThan(0);
});
