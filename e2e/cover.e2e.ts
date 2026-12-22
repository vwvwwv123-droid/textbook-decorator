import { expect, test } from '@playwright/test';
import { add, home, more } from './app';
import { makePdf } from './pdf';

test('표지: 사진 → 색면 표지 → 색 고르기 → 책장, 다시 열어도 유지', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await add(page, 'pdf', { name: 'hashing.pdf', mimeType: 'application/pdf', buffer: makePdf(['3.5 Consistent Hashing', '', 'Consistent hashing spreads data across nodes.']) });
  await more(page, '표지 만들기');

  // 지어낸 표지 그림
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 840;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f4e7cf'; g.fillRect(0, 0, 600, 840);
    g.fillStyle = '#24506b'; g.font = '900 72px "Malgun Gothic", sans-serif'; g.fillText('자료구조', 60, 130);
    g.fillStyle = '#e8663c'; g.beginPath(); g.arc(400, 400, 80, 0, 7); g.fill();
    g.fillStyle = '#24506b'; g.fillRect(0, 580, 600, 260);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByTestId('cover-input').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByRole('heading', { name: '표지 찍기' })).toBeVisible();
  if (process.env.COVER_SHOT) { // 제목 읽기는 글자 데이터를 내려받아야 해서 직접 확인할 때만
    await page.getByRole('button', { name: /읽은 제목 쓰기: .*자료구조/ }).click({ timeout: 60_000 });
    await expect(page.getByLabel('책 제목')).toHaveValue(/자료구조/);
  }
  await page.getByLabel('책 제목').fill('처음 만나는 자료구조');
  if (process.env.COVER_SHOT) await page.screenshot({ path: process.env.COVER_SHOT + '_crop.png' });
  await page.getByRole('button', { name: '표지로 바꾸기' }).click();
  await expect(page.getByRole('radio', { name: '원본 색' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cover-preview').locator('canvas')).toBeVisible();
  if (process.env.COVER_SHOT) await page.screenshot({ path: process.env.COVER_SHOT + '_pick.png', fullPage: true });

  await page.getByRole('radio', { name: '토마토' }).click();
  await page.getByRole('button', { name: '이 표지로 하기' }).click();
  await home(page);
  await page.reload();
  const book = page.getByRole('button', { name: /처음 만나는 자료구조/ });
  await expect(book.locator('canvas')).toBeVisible();
  expect(await book.locator('.cover').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(240, 67, 43)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // 표지·제목만 바뀌고 본문은 그대로
  await book.click();
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('원문과 같아요');
});
