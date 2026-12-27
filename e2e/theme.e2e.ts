import { expect, test } from '@playwright/test';
import { decodeHidden } from '../src/domain/watermark';
import { add, home, more } from './app';
import { makePdf } from './pdf';

async function addDoc(page: import('@playwright/test').Page) {
  await page.goto('/');
  const pdf = makePdf(['3.5 Consistent Hashing', '', 'Consistent hashing spreads data across nodes.', '', 'function getNode(key) {', 'return 1;', '}']);
  await add(page, 'pdf', { name: 'hashing.pdf', mimeType: 'application/pdf', buffer: pdf });
  await more(page, '테마·A4·인쇄');
  await expect(page.locator('.doc .num')).toHaveText('3.5');
}

test('테마 바꾸기 → 다시 열어도 유지 (F5)', async ({ page }) => {
  await addDoc(page);
  await expect(page.locator('.doc')).toHaveAttribute('data-theme', 'warm');
  await page.getByRole('radio', { name: '밤 공부' }).click();
  await expect(page.locator('.doc')).toHaveAttribute('data-theme', 'night');
  await page.reload();
  await page.getByRole('button', { name: /hashing/ }).click();
  await more(page, '테마·A4·인쇄');
  await expect(page.locator('.doc')).toHaveAttribute('data-theme', 'night');
});

test('워터마크: 이름이 찍히고, 본문 글에 숨은 기기번호 (F7)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByLabel('워터마크 이름').fill('테스트사용자');
  await page.getByRole('button', { name: '뒤로' }).click();
  await home(page);
  await addDoc(page);
  await expect(page.locator('.doc .wm-foot')).toContainText('테스트사용자');
  await expect(page.locator('.doc .wm-foot')).toContainText('공유 금지');
  const id = await page.evaluate(() => localStorage.getItem('deviceId'));
  const para = (await page.locator('.doc p').first().textContent()) ?? '';
  expect(para).toContain('Consistent hashing spreads data across nodes.');
  expect(decodeHidden(para)).toBe(id);
});

test('A4 보기·인쇄 화면 (F6)', async ({ page }) => {
  await addDoc(page);
  await page.getByRole('button', { name: 'A4 보기' }).click();
  await expect(page.locator('.sheet.a4')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('radio', { name: '밤 공부' })).toBeHidden();
  await expect(page.locator('.doc .wm-foot')).toBeVisible();
  if (process.env.A4_PDF) await page.pdf({ path: process.env.A4_PDF, format: 'A4', printBackground: true, preferCSSPageSize: true });
});
