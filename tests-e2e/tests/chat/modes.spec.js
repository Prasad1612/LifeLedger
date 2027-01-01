// Rules, Mixed, AI only and Just talk: what is answered by the app and what reaches the model.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');

const ROUTES = [
  // route, message, reaches the model?, text expected in the reply
  ['mixed', 'add task gym 6 am', false, 'Add task "gym"'],
  ['mixed', 'spent 250 on lunch', false, 'Record expense of 250'],
  ['mixed', 'today plan', false, 'No tasks planned'],
  ['mixed', 'how do I back up my data?', false, 'Import Backup'],
  ['mixed', 'help', false, 'COMMANDS'],
  ['mixed', '/help', false, 'COMMANDS'],
  ['mixed', '/nothing', false, 'Unknown command'],
  ['mixed', 'stop', false, 'Stopped'],
  ['mixed', 'how can I stay consistent?', true, 'FAKE MODEL REPLY'],
  ['mixed', 'hi', true, 'FAKE MODEL REPLY'],
  ['mixed', '/gemma hello', true, 'FAKE MODEL REPLY'],
  ['mixed', '/g hello', true, 'FAKE MODEL REPLY'],
  ['mixed', 'ai hello', true, 'FAKE MODEL REPLY'],
  ['mixed', '/quick how is my week', true, 'FAKE MODEL REPLY'],
  ['mixed', '/deep how am I doing', true, 'FAKE MODEL REPLY'],
  ['rules', 'how can I stay consistent?', false, 'did not understand'],
  ['rules', 'blah blah zz', false, 'did not understand'],
  ['rules', '/gemma hello', true, 'FAKE MODEL REPLY'],
  ['ai', 'how am I doing overall?', true, 'FAKE MODEL REPLY'],
  ['ai', '/help', false, 'COMMANDS'],
];
for (const [route, msg, toModel, text] of ROUTES) {
  cloudTest(`[${route}] "${msg}" -> ${toModel ? 'model' : 'app rules'}`, async ({ chat }) => {
    await chat.start(route);
    const reply = await chat.send(msg);
    expect(reply).toContain(text);
    expect(chat.calls.length > 0).toBe(toModel);
  });
}

cloudTest('without a model, a question offers to load one and downloads nothing', async ({ chat }) => {
  await chat.start('mixed', { model: false });
  const reply = await chat.send('how can I stay consistent?');
  expect(reply).toContain('No model is saved');
  await chat.press('Not now');
  await expect(chat.log).toContainText('not loading');
});

cloudTest('Just talk mode: a command-like sentence goes to the model and changes nothing', async ({ app, chat }) => {
  await chat.start('mixed', { extra: { talk: '1' } });
  await chat.send('add task secret mission');
  expect(chat.calls).toHaveLength(1);
  expect(await app.list('tasks')).toHaveLength(0);
});

cloudTest('Just talk mode remembers the previous turn', async ({ chat }) => {
  await chat.start('mixed', { extra: { talk: '1' } });
  await chat.send('my favourite colour is teal');
  await chat.send('what did I just say?');
  expect(JSON.stringify(chat.calls.at(-1))).toContain('teal');
});
