import { expect, test } from '@playwright/test';
import { more } from './app';

// 실제 사진으로 무료 엔진 품질 보기 (자동 테스트 아님, 손으로 실행)
// OCR_PHOTO=사진경로 OCR_TURNS=돌릴횟수 npx playwright test ocr-manual
// 교재 사진은 저작권 때문에 저장소에 넣지 않는다.
test('사진 → 무료 엔진 글자 읽기', async ({ page }) => {
  test.skip(!process.env.OCR_PHOTO, 'OCR_PHOTO가 없으면 건너뜀');
  test.setTimeout(300_000);
  await page.goto('/');
  await page.getByRole('button', { name: '책 넣기' }).click();
  await page.getByTestId('photo-input').setInputFiles(process.env.OCR_PHOTO!);
  for (let i = 0; i < Number(process.env.OCR_TURNS ?? 0); i++) await page.getByRole('button', { name: '↻ 돌리기' }).click();
  await page.getByRole('button', { name: '글자 읽기 시작' }).click();
  await expect(page.getByTestId('reader')).toBeVisible({ timeout: 280_000 });
  await more(page, '원문 확인');
  console.log('VERIFY: ' + (await page.getByTestId('verify').innerText()));
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '인쇄');
  console.log('OCR_RESULT_START\n' + (await page.locator('.doc').innerText()) + '\nOCR_RESULT_END');
  await page.screenshot({ path: process.env.OCR_SHOT ?? 'test-results/ocr.png', fullPage: true });
});
