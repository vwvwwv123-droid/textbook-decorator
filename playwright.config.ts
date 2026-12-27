import { defineConfig, devices } from '@playwright/test';

// 화면 흐름 확인 (실제 브라우저). npm run e2e
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 120_000,
  // 누를 것이 안 나오면 15초에 멈춰, 어느 줄에서 막혔는지 알려 준다 (없으면 시간 초과만 남는다)
  use: { actionTimeout: 15_000, baseURL: 'http://localhost:4319/', ...devices['Pixel 7'] },
  webServer: { command: 'npx vite preview --port 4319 --strictPort', url: 'http://localhost:4319/', reuseExistingServer: false },
});
