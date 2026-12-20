import { expect, test } from '@playwright/test';
import { makePdf } from './pdf';

test('글자 PDF → 칸 나누기 → 저장되어 목록에 남음 (F2·F4·N1)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('개발용 무료 엔진이에요')).toBeVisible();
  const pdf = makePdf(['3.5 Consistent Hashing', '', 'Consistent hashing spreads data across nodes', 'and moves only a few keys when a node is added.', '', 'function getNode(key, numNodes) {', 'return hashValue % numNodes;', '}']);
  await page.getByTestId('pdf-input').setInputFiles({ name: 'hashing.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(page.locator('.doc h2')).toContainText('Consistent Hashing');
  await expect(page.locator('.doc h2 .num')).toHaveText('3.5');
  await expect(page.locator('.doc p', { hasText: 'spreads data across nodes and moves only' })).toBeVisible();
  await expect(page.locator('.doc pre')).toContainText('return hashValue % numNodes;');
  await page.reload();
  await expect(page.getByRole('button', { name: /hashing/ })).toBeVisible();
});

test('보호(DRM·암호) PDF는 거절 (F3)', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('pdf-input').setInputFiles({ name: 'locked.pdf', mimeType: 'application/pdf', buffer: makePdf(['secret'], { encrypt: true }) });
  await expect(page.getByRole('alert')).toContainText('보호된(DRM·암호) 파일이라 처리할 수 없어요');
  await expect(page.getByText('아직 넣은 교재가 없어요.')).toBeVisible();
});
