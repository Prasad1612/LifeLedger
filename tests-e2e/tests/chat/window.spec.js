// The chat window: open, close, type, buttons, phone screen. Also runs on the phone-size project.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest } = require('../fixtures/local-chat');

cloudTest('header pill opens the chat, X closes it', async ({ app, chat }) => {
  await chat.start('rules');
  await app.page.locator('#llAiX').click();
  await expect(app.page.locator('#llAi')).not.toHaveClass(/open/);
});

cloudTest('send button sends and empties the input', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.input.fill('today plan');
  await app.page.locator('#llAiGo').click();
  await expect(chat.log.locator('.llai-m.me')).toContainText('today plan');
  await expect(chat.input).toHaveValue('');
});

cloudTest('Shift+Enter adds a new line without sending', async ({ chat }) => {
  await chat.start('rules');
  await chat.input.fill('line one');
  await chat.input.press('Shift+Enter');
  await expect(chat.input).toHaveValue('line one\n');
  await expect(chat.log.locator('.llai-m.me')).toHaveCount(0);
});

cloudTest('blank message is ignored', async ({ chat }) => {
  await chat.start('rules');
  await chat.send('    ');
  await expect(chat.log.locator('.llai-m.me')).toHaveCount(0);
});

cloudTest('clear button empties the conversation', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.send('help');
  await app.page.locator('#llAiClrBtn').click();
  await expect(chat.log.locator('.llai-m.me')).toHaveCount(0);
});

cloudTest('typing / shows command suggestions and picking one fills the input', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.input.fill('/de');
  await app.page.locator('#llAiSug button', { hasText: '/deep' }).click();
  await expect(chat.input).toHaveValue('/deep ');
});

cloudTest('Undo button opens history; tapping Revert twice undoes the change', async ({ app, chat }) => {
  await chat.start('rules');
  await chat.send('add task call mom');
  await chat.send('yes');
  await app.page.locator('#llAi button:visible', { hasText: 'Undo' }).first().click();
  const card = chat.log.locator('.llai-undo').last();
  await card.getByRole('button', { name: /Revert/ }).click();
  expect(await app.list('tasks')).toHaveLength(1);   // first tap only asks to confirm
  await card.getByRole('button', { name: 'Tap again' }).click();
  await expect.poll(() => app.list('tasks')).toHaveLength(0);
});

cloudTest('Think button toggles thinking', async ({ app, chat }) => {
  await chat.start('mixed');
  const btn = app.page.locator('#llAi button:visible', { hasText: 'Think:' }).first();
  await btn.click();
  await expect(btn).toContainText('On');
});

cloudTest('view button cycles float, side, full', async ({ app, chat }) => {
  await chat.start('rules');
  const box = app.page.locator('#llAi'), btn = app.page.locator('#llAiView');
  await btn.click(); await expect(box).toHaveClass(/side/);
  await btn.click(); await expect(box).toHaveClass(/full/);
  await btn.click(); await expect(box).not.toHaveClass(/side|full/);
});

cloudTest('mode button cycles through all three modes', async ({ app, chat }) => {
  await chat.start('rules');
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    await app.page.locator('#llAiRt').click();
    seen.add(await app.page.evaluate(() => localStorage.getItem('ll_ai_route')));
  }
  expect([...seen].sort()).toEqual(['ai', 'mixed', 'rules']);
});

for (const mode of ['quick', 'normal', 'deep']) {
  cloudTest(`/${mode} sets the answer length`, async ({ app, chat }) => {
    await chat.start('rules');
    await chat.send('/' + mode);
    await expect(app.page.locator(`#llAiModes button[data-m="${mode}"]`)).toHaveClass(/on/);
  });
}

cloudTest('/think on and off', async ({ app, chat }) => {
  await chat.start('mixed');
  await chat.send('/think on');
  await expect(app.page.locator('#llAiThink')).toContainText('On');
  await chat.send('/think off');
  await expect(app.page.locator('#llAiThink')).toContainText('Off');
});

localTest('chat works on a phone screen', async ({ chat }) => {
  await chat.open();
  const box = await chat.page.locator('#llAiTxt').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(chat.page.viewportSize().width + 1);
  await chat.send('add task phone test'); await chat.approve();
  expect(await chat.rows('tasks')).toHaveLength(1);
});
