import { defineConfig } from '@playwright/test';

// Files run side by side; the tests in one file run in order. CI also splits
// the files over several machines (.github/workflows/test.yml).
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: process.env.CI ? 3 : 4,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8765',
    actionTimeout: 5000,
    navigationTimeout: 10000,
    trace: 'retain-on-failure',
    launchOptions: {
      // Nothing leaves this machine: no visits in the real analytics, no real
      // accounts, and no test that fails because another site is down.
      args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
      // To use a Chromium that is already installed.
      ...(process.env.PW_CHROMIUM && { executablePath: process.env.PW_CHROMIUM }),
    },
  },
  webServer: [
    { command: 'node tests/server.mjs 8765', url: 'http://127.0.0.1:8765/', reuseExistingServer: !process.env.CI, timeout: 10000 },
    // Firebase on this machine, for the *.live.spec.js files.
    {
      command: 'npx firebase emulators:start --config tests/emulator/firebase.json --project demo-tests --only auth,firestore',
      url: 'http://127.0.0.1:9099/', reuseExistingServer: !process.env.CI, timeout: 90000,
      gracefulShutdown: { signal: 'SIGINT', timeout: 5000 },
    },
  ],
});
