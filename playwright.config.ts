import { defineConfig, devices } from '@playwright/test';

// 화면 흐름 확인 (실제 브라우저). npm run e2e
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 120_000,
  use: { baseURL: 'http://localhost:4319/', ...devices['Pixel 7'] },
  webServer: { command: 'npx vite preview --port 4319 --strictPort', url: 'http://localhost:4319/', reuseExistingServer: false },
});
