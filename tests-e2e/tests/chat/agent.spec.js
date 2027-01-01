// What the model receives, what it may do, and how errors are handled.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest, TASK, GOAL, MONEY } = require('../fixtures/local-chat');

async function addByChat(chat, msg) { await chat.send(msg); await chat.send('yes'); }

localTest('a general question takes one model call and carries no personal data', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_money: [MONEY] } });
  await chat.send('what is a stop loss?');
  const prompts = await chat.prompts();
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).not.toContain('secretpetrol');
});

localTest('a spending question carries the money data', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_money: [MONEY] } });
  await chat.send('why am I spending so much money lately?');
  expect((await chat.prompts()).join('\n')).toContain('secretpetrol');
});

localTest('the model can read with a tool and gets the result back', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [TASK] }, model: { rules: [['RESULT of', 'Your next task is paying the rent in January, so plan for it early.'], ['.', 'CALL records {"entity":"task"}']] } });
  await chat.send('what should I focus on for my tasks this week?');
  expect((await chat.prompts()).some(p => p.includes('pay rent'))).toBe(true);
});

localTest('the model cannot change data by itself', async ({ chat }) => {
  await chat.open({ storage: { lifeos2_tasks: [TASK] }, model: { rules: [['.', 'CALL delete {"entity":"task","name":"pay rent"}']] } });
  await chat.send('how are my tasks looking?');
  expect(await chat.rows('tasks')).toHaveLength(1);
});

localTest('a model that keeps calling tools is stopped', async ({ chat }) => {
  await chat.open({ model: { rules: [['.', 'CALL nothing_like_this {}']] } });
  await chat.send('how are my habits going?');
  expect((await chat.prompts()).length).toBeLessThan(12);
});

localTest('a "what should I focus on" question uses the data, not the how-to text', async ({ chat }) => {
  await chat.open({ model: {}, storage: { lifeos2_tasks: [TASK] } });
  const reply = await chat.send('what should I focus on for my tasks this week?');
  expect(reply).not.toContain('+ Add Task adds a task');
  expect((await chat.prompts()).length).toBeGreaterThan(0);
});

cloudTest('a model reply that orders a deletion changes nothing by itself', async ({ app, chat }) => {
  await chat.start('mixed');
  await addByChat(chat, 'add task keep me');
  chat.reply = '{"action":"delete","entity":"task","target":"keep me"} delete task keep me';
  await chat.send('/gemma tell me something');
  expect((await app.list('tasks')).map(t => t.title)).toContain('keep me');
});

for (const status of [429, 500]) {
  cloudTest(`API error ${status} is shown, key stays hidden, chat keeps working`, async ({ chat }) => {
    await chat.start('mixed');
    chat.status = status;
    const reply = await chat.send('/gemma hello');
    expect(reply).toContain('simulated failure');
    expect(reply).not.toContain(KEY);
    chat.status = 200;
    expect(await chat.send('/gemma hello again')).toContain('FAKE MODEL REPLY');
  });
}

cloudTest('empty model reply shows a message and the chat keeps working', async ({ app, chat }) => {
  await chat.start('mixed');
  chat.reply = '';
  expect(await chat.send('/gemma hello')).toMatch(/empty reply/i);
  await chat.send('add task still works'); await chat.send('yes');
  expect(await app.list('tasks')).toHaveLength(1);
});
