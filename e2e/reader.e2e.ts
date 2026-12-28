import { expect, test, type Page } from '@playwright/test';
import { add, home, more, openBars, setting } from './app';
import { makeEpub } from './epub';

const EPUB = { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() };
const count = (page: Page) => page.getByTestId('page-count').innerText();
const shot = async (page: Page, name: string) => { if (process.env.READER_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.READER_SHOT}_${name}.png` }); } };
/** 지금 쪽에서 눈에 보이는 문장들 */
const visible = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.flow [data-s]')].filter((e) => [...e.getClientRects()].some((r) => r.left >= 0 && r.right <= innerWidth)).map((e) => e.dataset.s!));

test('전자책: 장·그림·글자를 그대로 가져온다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.r-mark')).toHaveText('첫째 장'); // 아래 여백의 장 이름
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('원문과 같아요');
  await page.getByRole('button', { name: '닫기' }).click();
  await openBars(page);
  await page.getByRole('button', { name: '목차' }).click();
  await page.getByRole('button', { name: '둘째 장' }).click();
  await expect(page.locator('.flow')).toContainText('빵 세 개');
  await expect(page.locator('.flow img')).toHaveCount(1);
  await page.goBack();
  await home(page);
  await expect(page.getByRole('button', { name: '빵집의 숫자, 2장' })).toBeVisible();
});

test('전자책: DRM은 거절', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', { ...EPUB, buffer: makeEpub({ drm: true }) });
  await expect(page.getByRole('alert')).toContainText('보호된(DRM) 전자책');
});

test('읽기: 넘기기 → 형광펜 → 다시 열면 읽던 곳', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await openBars(page);
  await shot(page, 'phone_bars');
  await page.mouse.click(206, 400); // 가운데 → 글만
  await expect(page.getByRole('button', { name: '더보기' })).toBeHidden();
  await shot(page, 'phone');
  expect(await count(page)).toMatch(/^1 \/ /);
  await page.mouse.click(390, 400); // 오른쪽 → 다음
  await page.mouse.click(390, 400);
  expect(await count(page)).toMatch(/^3 \/ /);
  await page.waitForTimeout(300);

  // 문장 길게 누르기
  const key = (await visible(page))[2]!;
  const box = (await page.locator(`[data-s="${key}"]`).evaluate((e) => { const r = [...e.getClientRects()].find((q) => q.left >= 0 && q.right <= innerWidth)!; return { x: r.left + 20, y: r.top + 8 }; }));
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await expect(page.getByRole('button', { name: '분홍 형광펜' })).toBeVisible();
  await page.mouse.up();
  await shot(page, 'phone_pen');
  await page.getByRole('button', { name: '분홍 형광펜' }).click();
  await expect(page.locator('.flow [data-mark=pink]')).toHaveCount(1);
  expect(await count(page)).toMatch(/^3 \/ /);
  // 기기 DB에 저장될 때까지
  await expect.poll(() => page.evaluate(() => new Promise((res) => {
    const open = indexedDB.open('textbook-decorator');
    open.onsuccess = () => { open.result.transaction('marks').objectStore('marks').getAll().onsuccess = (e) => { open.result.close(); res((e.target as IDBRequest).result.map((m: { color: string; text: string }) => [m.color, m.text.length > 5])); }; };
  }))).toEqual([['pink', true]]);

  await page.reload();
  await page.getByRole('button', { name: /빵집의 숫자/ }).click();
  await expect(page.locator('.flow [data-mark=pink]')).toHaveCount(1);
  expect(await count(page)).toMatch(/^3 \/ /);
  await more(page, '내 표시');
  await expect(page.getByRole('dialog').locator('[data-mark=pink]')).toHaveCount(1);
});

test('읽기: 마지막 쪽 다음은 다음 장, 거꾸로도', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.locator('.flow')).toContainText('아침');
  const pages = Number((await count(page)).split(' / ')[1]);
  for (let i = 0; i < pages; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.flow')).toContainText('저녁');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.flow')).toContainText('아침');
  expect(await count(page)).toBe(`${pages} / ${pages}`);
});

test('글자·배경 설정과 책장 색이 다시 열어도 남는다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await openBars(page);
  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByLabel('글자 크기').fill('26');
  await page.getByRole('tab', { name: '종이' }).click();
  await page.getByRole('radio', { name: '밤' }).click();
  await shot(page, 'phone_look');
  await page.getByRole('button', { name: '닫기' }).click();
  await page.reload();
  await home(page);
  await setting(page, '책장 색');
  await page.getByRole('radio', { name: '세이지' }).click();
  await shot(page, 'phone_settings');
  await page.getByRole('button', { name: '뒤로' }).click();
  await home(page);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(219, 228, 220)');
  await page.getByRole('button', { name: /빵집의 숫자/ }).click();
  expect(await page.locator('.flow').evaluate((e) => getComputedStyle(e).fontSize)).toBe('26px');
  expect(await page.getByTestId('reader').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(25, 27, 30)');
});

// 갤럭시 기기의 브라우저 화면 크기 (CSS 픽셀, 어림값)
const SIZES = { 갤럭시폰: [360, 780], 갤럭시폰_가로: [780, 360], 태블릿_세로: [800, 1280], 태블릿_가로: [1280, 800], 화면나누기: [640, 800] } as const;

test('폰·태블릿·돌리기: 읽던 문장을 지키고, 글이 잘리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1280 });
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await expect(page.locator('.flow')).toContainText('아침');
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const reading = (await visible(page))[0]!;
  for (const [name, [width, height]] of Object.entries(SIZES)) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    // 읽던 문장이 이 쪽에서 시작한다
    expect(await visible(page), name).toContain(reading);
    const fit = await page.evaluate(() => {
      const view = document.querySelector('.view')!.getBoundingClientRect(), foot = document.querySelector('.r-foot')!.getBoundingClientRect();
      const lines = [...document.querySelectorAll('.flow [data-s]')].flatMap((e) => [...e.getClientRects()]).filter((r) => r.right > view.left + 2 && r.left < view.right - 2);
      return { cut: lines.filter((r) => r.left < view.left - 1 || r.right > view.right + 1 || r.bottom > foot.top + 6 || r.top < 0).length, lines: lines.length, wide: document.documentElement.scrollWidth <= innerWidth };
    });
    expect(fit.cut, name).toBe(0);
    expect(fit.lines, name).toBeGreaterThan(3);
    expect(fit.wide, name).toBe(true);
    expect(await page.getByTestId('reader').evaluate((e) => e.classList.contains('two')), name).toBe(name === '태블릿_가로');
    await openBars(page);
    await page.getByTestId('reader').evaluate((e) => e.classList.remove('open'));
    await shot(page, name);
  }
});

test('책장: 태블릿에서도 책이 알맞은 크기', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  for (let i = 0; i < 2; i++) {
    await add(page, 'epub', EPUB);
    await expect(page.getByTestId('reader')).toBeVisible();
    await page.goBack();
    await home(page);
  }
  await shot(page, 'home_tablet');
  const w = await page.locator('.cover').first().evaluate((e) => e.getBoundingClientRect().width);
  expect(w).toBeGreaterThan(150);
  expect(w).toBeLessThan(260);
  await page.getByRole('button', { name: '책 넣기' }).click();
  await shot(page, 'home_add');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await shot(page, 'home_phone');
});
