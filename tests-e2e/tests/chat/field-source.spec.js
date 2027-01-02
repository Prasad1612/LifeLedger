const { test, expect } = require('../fixtures/local-chat');

test('words you typed are "you said", even when the model only repeats its instructions', async ({ chat }) => {
  await chat.open({ model: { rules: [['call mom', 'DATES: today is Thursday. Never write the word "Label".']] } });
  await chat.send('add task call mom tomorrow 6 pm');
  const card = chat.page.locator('#llAiLog .llai-plan').filter({ hasText: 'Create task' }).first();
  await expect(card).toContainText('3 from your words, 0 by the AI, 1 by the system');
  await expect(card).toContainText('read by app rules');
});
