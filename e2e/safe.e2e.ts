// 책을 잃지 않게 (점검 보고서 1단계): 백업·되살리기, 저장 실패 안내, 설정 바로 저장, 가려지지 않는 첫 줄
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { add, home, more, openBars, setting } from './app';
import { makeEpub } from './epub';
import { makePdf } from './pdf';

const EPUB = { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() };
const shot = async (page: Page, name: string) => { if (process.env.SAFE_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SAFE_SHOT}_${name}.png` }); } };

/** 지금 쪽의 한 문장을 길게 눌러 칠한다 */
async function paint(page: Page, key: string) {
  const box = await page.locator(`[data-s="${key}"]`).evaluate((e) => { const r = e.getClientRects()[0]!; return { x: r.left + 20, y: r.top + 8 }; });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await expect(page.getByRole('button', { name: '분홍 형광펜' })).toBeVisible();
  await page.mouse.up();
  await page.getByRole('button', { name: '분홍 형광펜' }).click();
}

test('백업: 데이터를 모두 지워도 책·형광펜·표지·그림·읽던 곳이 돌아온다', async ({ page, browser }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.locator('.flow')).toContainText('아침');
  await paint(page, '1.1:1');
  await expect(page.locator('.flow [data-mark=pink]')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const place = await page.getByTestId('page-count').innerText();
  expect(place).toMatch(/^3 /);
  await more(page, '표지 만들기');
  await page.getByRole('radio', { name: '토마토' }).click();
  await page.getByRole('button', { name: '이 표지로 하기' }).click();
  await home(page);
  await setting(page, '사진 읽기');
  await page.getByRole('radio', { name: '유료' }).click();
  await page.getByLabel('Claude API 키').fill('sk-ant-secret');
  await setting(page, '백업');
  await expect(page.getByTestId('last-backup')).toHaveText('아직 백업한 적이 없어요.');
  await shot(page, 'settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 파일 만들기' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^책꾸-백업-\d{4}-\d\d-\d\d\.chaekku$/);
  await expect(page.getByTestId('last-backup')).toContainText('마지막 백업');
  const saved = { name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: readFileSync(await file.path()) };

  // 아무것도 없는 새 브라우저
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fresh = await context.newPage();
  await fresh.goto('/');
  await expect(fresh.getByText('아직 넣은 교재가 없어요')).toBeVisible();
  await shot(fresh, 'empty');
  await fresh.getByTestId('backup-input').setInputFiles({ ...saved, buffer: Buffer.from('아무 파일') });
  await expect(fresh.getByRole('alert')).toContainText('백업 파일이 아니에요');
  await fresh.getByTestId('backup-input').setInputFiles(saved);
  await expect(fresh.getByRole('status')).toHaveText('책 1권을 되살렸어요.');
  await shot(fresh, 'restored');
  expect(await fresh.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('sk-ant-secret');
  const book = fresh.getByRole('button', { name: /빵집의 숫자/ });
  expect(await book.locator('.cover').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(240, 67, 43)');
  await book.click();
  await expect(fresh.getByTestId('page-count')).toHaveText(/^[2-9] /); // 화면 크기가 달라 쪽 번호는 다를 수 있다
  await more(fresh, '내 표시');
  await expect(fresh.getByRole('dialog').locator('[data-mark=pink]')).toHaveCount(1);
  await fresh.getByRole('button', { name: '닫기' }).click();
  await fresh.getByRole('button', { name: '목차' }).click();
  await fresh.getByRole('button', { name: '둘째 장' }).click();
  await expect.poll(() => fresh.locator('.flow img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1);
  await more(fresh, '원문 확인');
  await expect(fresh.getByTestId('verify')).toContainText('원문과 같아요');
  await context.close();

  // 이미 있는 책은 그대로 둔다
  await page.getByTestId('backup-input').setInputFiles(saved);
  await expect(page.getByRole('status')).toHaveText('책 0권을 되살렸어요. 이미 있는 1권은 그대로 뒀어요.');
});

test('저장 공간이 꽉 차면 형광펜을 되돌리고 알려 준다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.locator('.flow')).toContainText('아침');
  // 크롬은 남은 용량을 한동안 기억해서 용량을 줄여도 바로 막히지 않는다. 그래서 오류를 흉내 낸다
  await page.evaluate(() => {
    const w = window as unknown as { full?: boolean }, put = IDBObjectStore.prototype.put;
    w.full = true;
    IDBObjectStore.prototype.put = function (...a) { if (w.full) throw new DOMException('꽉 참', 'QuotaExceededError'); return put.apply(this, a); };
  });
  await paint(page, '1.1:1');
  await expect(page.getByRole('alert')).toContainText('저장 공간이 부족해서');
  await expect(page.locator('.flow [data-mark]')).toHaveCount(0);
  await shot(page, 'full');
  await page.evaluate(() => { (window as unknown as { full?: boolean }).full = false; });
  await paint(page, '1.1:1');
  await expect(page.locator('.flow [data-mark=pink]')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('기기 저장소를 못 열면 이유와 다시 시도가 나온다', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) {
      if (!(window as unknown as { unlocked?: boolean }).unlocked) throw new DOMException('막힘', 'SecurityError');
      return open.apply(this, a);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('책장을 열 수 없어요');
  await shot(page, 'locked');
  await page.evaluate(() => { (window as unknown as { unlocked?: boolean }).unlocked = true; });
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByText('아직 넣은 교재가 없어요')).toBeVisible();
});

test('설정 저장소가 막혀도 앱이 열린다', async ({ page }) => {
  await page.addInitScript(() => {
    for (const f of ['getItem', 'setItem', 'removeItem'] as const) Storage.prototype[f] = () => { throw new DOMException('막힘', 'SecurityError'); };
  });
  await page.goto('/');
  await home(page);
  await setting(page, '책장 색');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('radio', { name: '세이지' }).click();
  await expect(page.getByRole('alert')).toContainText('설정을 저장하지 못했어요');
});

test('설정: 고치고 뒤로 가도 남는다', async ({ page }) => {
  await page.goto('/');
  await setting(page, '워터마크 설정');
  await page.getByLabel('워터마크 이름').fill('빵집 주인');
  await setting(page, '사진 읽기');
  await page.getByRole('radio', { name: '유료' }).click();
  await page.getByLabel('환율').fill('1500');
  await page.goBack(); // 갤럭시 뒤로 가기
  await home(page);
  await page.reload();
  await setting(page, '워터마크 설정');
  await setting(page, '사진 읽기');
  await expect(page.getByLabel('워터마크 이름')).toHaveValue('빵집 주인');
  await expect(page.getByRole('radio', { name: '유료' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('환율')).toHaveValue('1500');
});

test('읽기: 단추가 늘 보이고 첫 줄을 가리지 않으며, 가운데를 누르면 글만 보인다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.getByTestId('reader')).toBeVisible();
  for (const name of ['더보기', '목차', '찾기', '펜', '편집', '꾸미기']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(page.getByText('가운데 글만 보기')).toBeVisible();
  await page.mouse.click(206, 400);
  await expect(page.getByRole('button', { name: '펜', exact: true })).toBeHidden();
  await expect(page.getByText('공유 금지')).toHaveCount(0); // 워터마크는 인쇄 화면에만
  for (const [width, height] of [[360, 780], [780, 360], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    expect(await page.locator('.r-mark').evaluate((e) => e.scrollWidth <= e.clientWidth), '사용법이 잘리지 않는다').toBe(true);
    await openBars(page);
    await page.waitForTimeout(300);
    const line = await page.locator('.flow [data-s="1.0:0"]').evaluate((e) => e.getClientRects()[0]!.top);
    const bar = await page.locator('.r-top').evaluate((e) => e.getBoundingClientRect().bottom);
    expect(line, `${width}×${height}`).toBeGreaterThanOrEqual(bar);
    await shot(page, `bars_${width}`);
    await page.getByTestId('reader').evaluate((e) => e.classList.remove('open'));
    await page.waitForTimeout(300);
    await shot(page, `first_${width}`);
  }
});

test('테마: "1. 제목"의 점이 남아 원문과 같다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'pdf', { name: 'dots.pdf', mimeType: 'application/pdf', buffer: makePdf(['1. Getting Started', '', 'Bread is counted every morning.', '', 'function count(bread) {', 'return 1;', '}']) });
  await more(page, '인쇄');
  await expect(page.locator('.doc .num')).toHaveText('1.');
  await expect(page.getByTestId('verify')).toHaveCount(0); // 원문과 다르면 여기에 경고가 나온다
});
