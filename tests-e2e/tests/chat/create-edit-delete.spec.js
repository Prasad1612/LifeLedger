// Add, edit and delete through the chat, for every item type.
const { test: localTest, expect } = require('../fixtures/local-chat');

// [name, data key, message that adds it, how you refer to it]
const ITEMS = [
  ['task', 'tasks', 'add task kappa', 'kappa'],
  ['goal', 'goals', 'add goal kappa', 'kappa'],
  ['habit', 'habits', 'add habit kappa', 'kappa'],
  ['expense', 'money', 'add expense 99 kappa', 'kappa'],
  ['learning', 'learnings', 'add learning kappa', 'kappa'],
  ['quote', 'motivationQuotes', 'add quote kappa', 'kappa'],
  ['rule', 'reminders', 'add rule kappa', 'kappa'],
  ['trade', 'trades', 'add trade KAPPA long entry 100 qty 5', 'KAPPA'],
  ['strategy', 'strategies', 'add strategy kappa', 'kappa'],
  ['market plan', 'marketPlans', 'add market plan for today', 'today'],
  ['strength', 'strengths', 'add strength kappa', 'kappa'],
  ['watchlist stock', 'watchlist', 'add KAPPA to watchlist because test', 'KAPPA'],
  ['trading style', 'tradeStyles', 'add trading style kappa', 'kappa'],
  ['market note', 'mktKnowledge', 'add market note kappa', 'kappa'],
  ['checklist', 'checklists', 'create checklist Kappa: a, b', 'kappa'],
  ['note', 'lifeos_stickynotes', 'add note kappa', 'kappa'],
  ['diary', 'diary', 'diary: kappa day', 'today'],
];
for (const [name, key, add, ref] of ITEMS) {
  localTest(`chat ${name}: add, edit, delete`, async ({ chat }) => {
    await chat.open();
    const start = (await chat.rows(key)).length;       // some lists start with built-in entries
    await chat.send(add); await chat.approve();
    const added = await chat.rows(key);
    expect(added.length, 'added').toBe(start + 1);
    if (name === 'checklist') expect(added.at(-1).items).toHaveLength(2);

    await chat.send('cancel');
    expect(await chat.send(`edit ${name} ${ref}`)).not.toMatch(/could not find|couldn't find|No rule matched/i);

    await chat.send('cancel');
    await chat.send(`delete ${name} ${ref}`); await chat.approve();
    expect((await chat.rows(key)).length, 'deleted').toBe(start);
  });
}
