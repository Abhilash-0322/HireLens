import { defineConfig } from '@playwright/test';

const url = process.env.HIRELENS_TEST_URL || 'http://localhost:4181';
export default defineConfig({
  testDir: './test',
  testMatch: '**/*.spec.js',
  use: { baseURL: url, channel: 'chrome' },
  webServer: process.env.HIRELENS_TEST_URL ? undefined : {
    command: 'PORT=4181 npm run dev',
    url,
    reuseExistingServer: false,
  },
});
