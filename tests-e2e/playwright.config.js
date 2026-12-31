const { defineConfig, devices } = require('@playwright/test');
const path = require('path');
// The app folder is the parent of this one. Override with APP_DIR=/path/to/LifeLedger
const appDir = process.env.APP_DIR || path.resolve(__dirname, '..');
module.exports = defineConfig({
  testDir: './tests',
  timeout: 90_000,
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:8123', serviceWorkers: 'block', trace: 'off', contextOptions: { reducedMotion: 'reduce' }, screenshot: 'only-on-failure' },
  webServer: { command: `npx http-server "${appDir}" -p 8123 -c-1 -s`, url: 'http://127.0.0.1:8123/index.html', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', testMatch: /navigation|chat-mobile/, use: { ...devices['Pixel 7'] } },
  ],
});
