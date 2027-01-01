// Slash commands and opening tabs by chat.
const { test: cloudTest, expect, KEY } = require('../fixtures/cloud-chat');
const { test: localTest, TASK, GOAL, MONEY } = require('../fixtures/local-chat');

const TABS = ['dashboard', 'money', 'goals', 'habits', 'diary', 'learning', 'calendar', 'analytics', 'psychology',
  'settings', 'log', 'strengths', 'trading', 'watchlist', 'checklists'];
for (const command of ['/', '/mcp', '/skills', '/memory', '/history', '/saved', '/tasks', '/roles', '/agents', '/agent', '/brain', '/notify', '/think', '/fast', '/auto', '/view', '/stop', 'check']) {
  localTest(`command ${command} runs without errors`, async ({ chat }) => {
    await chat.open();
    await chat.send(command);                          // the fixture fails on any JavaScript error
  });
}

localTest('/clear empties the chat', async ({ chat }) => {
  await chat.open();
  await chat.send('show my pending tasks');
  await chat.send('/clear');
  await expect(chat.page.locator('#llAiLog .llai-m')).toHaveCount(0);
});

for (const tab of TABS) {
  cloudTest(`chat opens the ${tab} tab`, async ({ app, chat }) => {
    await chat.start('rules');
    await chat.send(`open ${tab} tab`);
    await expect(app.page.locator(`#page-${tab}`)).toHaveClass(/active/);
    expect(chat.calls).toHaveLength(0);
  });
}
