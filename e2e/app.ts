// 테스트에서 함께 쓰는 화면 조작
import { expect, type Locator, type Page } from '@playwright/test';

type Upload = { name: string; mimeType: string; buffer: Buffer };

/** 더하기 → 파일 넣기 */
export async function add(page: Page, kind: 'photo' | 'pdf' | 'epub', file: Upload | Upload[]) {
  await page.getByRole('button', { name: '책 넣기' }).click();
  await page.getByTestId(`${kind}-input`).setInputFiles(file);
}

/** 읽기 화면 메뉴 열기 (이미 열려 있으면 그대로) */
export async function openBars(page: Page) {
  const reader = page.getByTestId('reader');
  await expect(reader).toBeVisible();
  // 메뉴가 닫히는 중(0.2초)에 누르면, 사라지는 메뉴가 클릭을 가로채서 다시 열리지 않는다
  await reader.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
  if (!(await reader.evaluate((e) => e.classList.contains('open')))) {
    const { width, height } = page.viewportSize()!;
    await page.mouse.click(width / 2, height - 90);
  }
  await expect(page.getByRole('button', { name: '더보기' })).toBeVisible();
}

export async function more(page: Page, item: string) {
  await openBars(page);
  await page.getByRole('button', { name: '더보기' }).click();
  await page.getByRole('button', { name: item }).click();
}

/** 설정 열고 줄 하나 펼치기 */
export async function setting(page: Page, row: '책장 색' | '백업' | '워터마크 설정' | '사진 읽기') {
  if (!(await page.getByRole('heading', { name: '설정' }).isVisible())) await page.getByRole('button', { name: '설정' }).click();
  await page.locator('summary', { hasText: row }).click();
}

export const home = (page: Page) => expect(page.getByRole('heading', { name: '책꾸' })).toBeVisible();

/** 문장을 길게 누른다 */
export async function hold(page: Page, s: Locator) {
  const box = (await s.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 8);
  await page.mouse.down();
  await expect(page.getByRole('button', { name: '고치기' })).toBeVisible();
  await page.mouse.up();
}
export const sentence = (page: Page, text: string) => page.locator('.flow [data-s]', { hasText: text });
