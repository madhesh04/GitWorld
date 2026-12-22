import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:3210' },
  webServer: { command: 'npx next start -p 3210', url: 'http://localhost:3210', reuseExistingServer: !process.env.CI },
});
