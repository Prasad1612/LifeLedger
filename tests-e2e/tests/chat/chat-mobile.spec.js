// Phone screen: the chat opens, fits, and can add a task.
const { test, expect } = require('./chat-helpers');

test('chat works on a phone screen', async ({ chat }) => {
  await chat.open();
  const box = await chat.page.locator('#llAiTxt').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(chat.page.viewportSize().width + 1);
  await chat.send('add task phone test'); await chat.approve();
  expect(await chat.rows('tasks')).toHaveLength(1);
});
