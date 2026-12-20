import { expect, test } from '@playwright/test';

// 손 실행: 배포된 주소가 실제로 뜨는지. LIVE_URL이 없으면 건너뛴다
test('배포 주소 확인', async ({ page }) => {
  test.skip(!process.env.LIVE_URL, 'LIVE_URL 없음');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  page.on('requestfailed', (r) => errors.push('failed: ' + r.url()));
  await page.goto(process.env.LIVE_URL!);
  await page.waitForTimeout(3000);
  console.log('LIVE_ERRORS ' + JSON.stringify(errors));
  if (process.env.LIVE_SHOT) await page.screenshot({ path: process.env.LIVE_SHOT });
  await expect(page.getByRole('heading', { name: /교재꾸미기/ })).toBeVisible();
});
