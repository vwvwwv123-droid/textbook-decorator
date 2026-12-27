// 인쇄 화면: 테마, 여백·글자, 한 장에 맞추기, 워터마크
import { expect, test, type Page } from '@playwright/test';
import { decodeHidden } from '../src/domain/watermark';
import { add, home, more, setting } from './app';
import { makeEpub } from './epub';
import { makePdf } from './pdf';

const PDF = { name: 'hashing.pdf', mimeType: 'application/pdf', buffer: makePdf(['3.5 Consistent Hashing', '', 'Consistent hashing spreads data across nodes.', '', 'function getNode(key) {', 'return 1;', '}']) };
const EPUB = { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() };
const shot = async (page: Page, name: string) => { if (process.env.PRINT_SHOT) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.PRINT_SHOT}_${name}.png` }); } };

async function openPrint(page: Page, kind: 'pdf' | 'epub' = 'pdf') {
  await page.goto('/');
  await add(page, kind, kind === 'pdf' ? PDF : EPUB);
  await more(page, '인쇄');
  await expect(page.getByTestId('paper')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
}
/** 화면에 보이는 장 수 */
const shown = async (page: Page) => { const t = await page.getByTestId('paper-count').innerText(); return t === '한 장' ? 1 : Number(/\/ (\d+)장/.exec(t)![1]); };
/** 실제로 인쇄되는 장 수 */
async function printed(page: Page, name?: string) {
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, ...(name && process.env.PRINT_SHOT ? { path: `${process.env.PRINT_SHOT}_${name}.pdf` } : {}) });
  return pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length;
}
const set = async (page: Page, name: string, value: number) => { await page.getByLabel(name, { exact: true }).fill(String(value)); await page.waitForTimeout(100); };

test('테마 바꾸기 → 다시 열어도 유지 (F5)', async ({ page }) => {
  await openPrint(page);
  await expect(page.locator('.doc .num')).toHaveText('3.5');
  await expect(page.getByRole('radiogroup', { name: '테마' }).getByRole('radio')).toHaveCount(2);
  await expect(page.getByTestId('paper')).toHaveAttribute('data-theme', 'mono');
  await page.getByRole('radio', { name: '따뜻하게' }).click();
  await expect(page.getByTestId('paper')).toHaveAttribute('data-theme', 'warm');
  await page.getByRole('button', { name: '뒤로' }).click();
  await more(page, '인쇄');
  await expect(page.getByTestId('paper')).toHaveAttribute('data-theme', 'warm');
});

test('워터마크: 이름이 찍히고, 본문 글에 숨은 기기번호 (F7)', async ({ page }) => {
  await page.goto('/');
  await setting(page, '워터마크 설정');
  await page.getByLabel('워터마크 이름').fill('테스트사용자');
  await page.getByRole('button', { name: '뒤로' }).click();
  await home(page);
  await openPrint(page);
  await expect(page.locator('.doc .wm-foot')).toContainText('테스트사용자');
  await expect(page.locator('.doc .wm-foot')).toContainText('공유 금지');
  const id = await page.evaluate(() => localStorage.getItem('deviceId'));
  const para = (await page.locator('.doc p').first().textContent()) ?? '';
  expect(para).toContain('Consistent hashing spreads data across nodes.');
  expect(decodeHidden(para)).toBe(id);
});

test('여백·글자: 화면의 장 수가 실제 인쇄와 같고, 다시 열어도 남는다 (F6)', async ({ page }) => {
  await openPrint(page, 'epub');
  const first = await shown(page);
  expect(first).toBeGreaterThan(1);
  await shot(page, 'phone');
  expect(await printed(page, 'default')).toBe(first);
  await page.getByRole('button', { name: '여백·글자' }).click();
  await shot(page, 'phone_panel');
  for (const [side, top, gap, size, line] of [[5, 5, -8, 9, 1.4], [40, 40, 15, 14, 2.2], [25, 10, 3, 11.3, 1.6], [10, 30, 0, 16, 1.85]] as const) {
    await set(page, '양옆 여백', side);
    await set(page, '위아래 여백', top);
    await set(page, '자간', gap);
    await set(page, '글자 크기', size);
    await set(page, '줄 간격', line);
    expect(await printed(page), [side, top, gap, size, line].join()).toBe(await shown(page));
  }
  // 마지막 장까지 넘기면 글의 끝이 종이 안에 보인다
  while (await page.getByRole('button', { name: '다음 장' }).isEnabled()) await page.getByRole('button', { name: '다음 장' }).click();
  const [foot, sheet] = await Promise.all(['.wm-foot', '.paper'].map((s) => page.locator(s).boundingBox()));
  expect(foot!.x).toBeGreaterThan(sheet!.x);
  expect(foot!.x + foot!.width).toBeLessThan(sheet!.x + sheet!.width);
  await page.getByRole('button', { name: '뒤로' }).click();
  await more(page, '인쇄');
  await page.getByRole('button', { name: '여백·글자' }).click();
  await expect(page.getByLabel('양옆 여백')).toHaveValue('10');
  await expect(page.getByLabel('글자 크기')).toHaveValue('16');
  await page.getByRole('button', { name: '처음대로' }).click();
  await expect.poll(() => shown(page)).toBe(first);
});

test('한 장에 맞추기: 정말 한 장으로 인쇄되고, 너무 길면 이유를 말한다 (F6)', async ({ page }) => {
  await openPrint(page, 'epub');
  await page.getByRole('button', { name: '여백·글자' }).click();
  await page.getByRole('button', { name: '한 장에 맞추기' }).click();
  const said = await page.getByRole('status').innerText();
  if (said.includes('한 장에 맞췄어요')) expect(await printed(page)).toBe(1);
  else { expect(said).toMatch(/한 장에는 안 들어가요.*장이에요/); expect(await shown(page)).toBeGreaterThan(1); }

  // 두 장이 조금 넘는 글
  await page.goto('/');
  const lines = Array.from({ length: 13 }, (_, i) => [`Day ${i + 1}. The baker counts what is left and decides how much to bake today.`, 'Too many loaves go to waste and too few send people home with nothing.', 'So the numbers written down every evening become the best teacher of all.', '']).flat();
  await add(page, 'pdf', { ...PDF, name: 'long.pdf', buffer: makePdf(lines.slice(0, 35)) });
  await more(page, '인쇄');
  await page.getByRole('button', { name: '여백·글자' }).click();
  await set(page, '글자 크기', 18);
  expect(await shown(page)).toBeGreaterThan(1);
  await page.getByRole('button', { name: '한 장에 맞추기' }).click();
  await expect(page.getByRole('status')).toHaveText('한 장에 맞췄어요.');
  await expect(page.getByTestId('paper-count')).toHaveText('한 장');
  await shot(page, 'fit');
  expect(await printed(page, 'fit')).toBe(1);
  expect(Number(await page.getByLabel('글자 크기').inputValue())).toBeGreaterThan(8);
});

test('인쇄 화면: 폰과 태블릿에서 종이가 통째로 보인다', async ({ page }) => {
  await openPrint(page);
  await page.getByRole('radio', { name: '따뜻하게' }).click();
  await printed(page, 'warm');
  // 인쇄할 때 짧은 글도 종이 폭을 다 쓴다 (가운데로 몰리지 않는다)
  await page.emulateMedia({ media: 'print' });
  const [doc, body] = await Promise.all(['.doc', 'body'].map(async (s) => (await page.locator(s).boundingBox())!));
  expect(doc!.width).toBeCloseTo(body!.width, 0);
  await page.emulateMedia({ media: null });
  for (const [width, height] of [[360, 640], [390, 844], [800, 1280], [1280, 800], [780, 360]] as const) {
    await page.setViewportSize({ width, height });
    for (const open of [false, true]) {
      const toggle = page.getByRole('button', { name: open ? '여백·글자' : '접기' });
      if (await toggle.isVisible()) await toggle.click();
      await page.waitForTimeout(150);
      const [sheet, desk] = await Promise.all(['.paper', '.p-desk'].map(async (s) => (await page.locator(s).boundingBox())!));
      const at = `${width}×${height} ${open}`;
      expect(sheet!.x, at).toBeGreaterThanOrEqual(desk!.x);
      expect(sheet!.y, at).toBeGreaterThanOrEqual(desk!.y);
      expect(sheet!.x + sheet!.width, at).toBeLessThanOrEqual(desk!.x + desk!.width);
      expect(sheet!.y + sheet!.height, at).toBeLessThanOrEqual(desk!.y + desk!.height);
      expect(sheet!.height, at).toBeGreaterThan(150);
      await expect(page.getByRole('button', { name: '인쇄하기' })).toBeInViewport({ ratio: 1 });
      await shot(page, `${width}_${open}`);
    }
  }
});
