// 책장: 두 손가락으로 줄이기, 카테고리, 순서, 꾸미기, 책 펼치기 (9·10차 시안)
import { expect, test, type Locator, type Page } from '@playwright/test';
import { add, home, sentence } from './app';
import { makeEpub } from './epub';

const shot = async (page: Page, name: string) => { if (process.env.HOME_SHOT) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.HOME_SHOT}_${name}.png` }); } };
const TITLES = ['운영체제', '영어 독해', '한국사 정리', '자료구조', '필수 단어', '네트워크', '데이터베이스 시스템', '철학 입문', '알고리즘', '영문법', '컴퓨터 구조', '경제 기초'];

/** 지어낸 책을 바로 책장에 꽂는다. 제목 순서가 최근 순서다 */
async function shelve(page: Page, titles = TITLES) {
  await page.goto('/');
  await home(page);
  await page.evaluate((titles) => new Promise<void>((done, fail) => {
    const open = indexedDB.open('textbook-decorator');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('books', 'readwrite');
      titles.forEach((title, i) => tx.objectStore('books').put({ id: 'book' + i, title, createdAt: new Date(Date.UTC(2026, 10, 28 - i)).toISOString(), source: 'pdf', engine: 'free', pages: 3 }));
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }), titles);
  await page.reload();
  await expect(page.locator('.book')).toHaveCount(titles.length);
}
const settled = (page: Page) => page.waitForTimeout(650);
/** 맨 윗줄에 있는 것 (책과 소품) */
const topRow = (page: Page) => page.locator('.shelves > :is(.book, .hb-props):not([hidden])').evaluateAll((all) => all.filter((e) => (e as HTMLElement).offsetTop < 20).length);
const titles = (page: Page) => page.locator('.book-title').allInnerTexts();
const names = (page: Page) => page.locator('.book').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!.split(',')[0]));
const book = (page: Page, title: string) => page.getByRole('button', { name: new RegExp('^' + title + ', ') });
const sheet = async (page: Page, title: string) => { await book(page, title).click({ button: 'right' }); return page.getByRole('dialog', { name: '책 설정' }); };
async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await settled(page);
}
async function pinch(page: Page, from: number, to: number) {
  const cdp = await page.context().newCDPSession(page), at = (d: number) => [{ x: 200 - d, y: 420 - d, id: 0 }, { x: 200 + d, y: 420 + d, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 10) }); await page.waitForTimeout(16); }
  await page.waitForTimeout(700); // 손가락을 댄 채로 있어도 길게 누르기로 보지 않는다
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settled(page);
}

test('두 손가락: 모으면 한 줄에 다섯 권, 벌리면 두 권. 다시 열어도 남는다', async ({ page }) => {
  await shelve(page);
  await expect(page.getByText('두 손가락을 모으면')).toBeVisible();
  expect(await topRow(page)).toBe(2);
  await shot(page, 'big');
  await pinch(page, 110, 40);
  expect(await topRow(page)).toBe(5);
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByTestId('reader')).toHaveCount(0);
  await expect(page.getByText('두 손가락을 모으면')).toHaveCount(0); // 써 본 손짓은 더 알려 주지 않는다
  await shot(page, 'small');
  await page.reload();
  await expect(page.locator('.book')).toHaveCount(TITLES.length);
  expect(await topRow(page)).toBe(5);
  await pinch(page, 40, 110);
  expect(await topRow(page)).toBe(2);
  expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, visualViewport!.scale])).toEqual([0, 1]);
});

test('카테고리: 책 설정에서 만들고 고르면 접히고 이름이 남는다. 카테고리별로 보면 모자란 자리는 옆면', async ({ page }) => {
  await shelve(page);
  const s = await sheet(page, '운영체제'), tag = s.getByRole('button', { name: /^카테고리/ });
  await expect(tag).toHaveText(/없음/);
  await shot(page, 'sheet');
  await tag.click();
  await s.getByRole('button', { name: '새로 만들기' }).click();
  await page.keyboard.type('컴퓨터');
  await shot(page, 'sheet_new');
  await page.keyboard.press('Enter');
  await expect(tag).toHaveText(/컴퓨터/);
  await expect(tag).toHaveAttribute('aria-expanded', 'false');
  await expect(s.getByRole('radio', { name: '컴퓨터' })).toBeHidden();
  await s.getByRole('button', { name: '닫기' }).click();
  for (const t of ['자료구조', '네트워크', '데이터베이스 시스템', '알고리즘', '컴퓨터 구조', '경제 기초']) {
    const d = await sheet(page, t);
    await d.getByRole('button', { name: /^카테고리/ }).click();
    if (t === '자료구조') await shot(page, 'sheet_open');
    await d.getByRole('radio', { name: '컴퓨터' }).click();
    await expect(d.getByRole('button', { name: /^카테고리/ })).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: '보기와 순서' }).click();
  await page.getByRole('radio', { name: '카테고리별' }).click();
  await page.getByRole('radio', { name: '작게' }).click();
  await shot(page, 'view');
  await page.getByRole('button', { name: '닫기' }).click();
  await settled(page);
  await expect(page.locator('.hb-label')).toHaveText([/컴퓨터.*7권/, /나누지 않은 책.*5권/]);
  expect(await page.locator('.book').evaluateAll((all) => all.map((e) => (e.classList.contains('spine') ? 's' : 'c')).join(''))).toMatch(/^c+s+c{5}$/);
  await shot(page, 'cat');
  await page.locator('.book.spine').first().click({ button: 'right' }); // 옆면도 길게 누를 수 있다
  await expect(page.getByRole('dialog', { name: '책 설정' })).toBeVisible();
});

test('카테고리 편집: 넣기, 이름, 색, 끌어서 순서, 지우고 되돌리기. 창은 그대로다', async ({ page }) => {
  await shelve(page, TITLES.slice(0, 3));
  await page.getByRole('button', { name: '보기와 순서' }).click();
  await page.getByRole('radio', { name: '카테고리별' }).click();
  await page.getByRole('button', { name: '닫기' }).click();
  await page.getByRole('button', { name: '카테고리 편집' }).click();
  const d = page.getByRole('dialog', { name: '카테고리 편집' }), list = () => d.locator('.hb-cat-name').allInnerTexts();
  for (const n of ['컴퓨터', '영어', '교양']) { await d.getByLabel('새 카테고리 이름').fill(n); await d.getByRole('button', { name: '넣기' }).click(); }
  await d.getByLabel('새 카테고리 이름').fill('영어');
  await d.getByRole('button', { name: '넣기' }).click();
  await expect(d.getByRole('alert')).toContainText('이미 있어요');
  expect(await list()).toEqual(['컴퓨터', '영어', '교양']);
  await d.evaluate((e) => { (e as HTMLElement).dataset.same = 'yes'; });
  await settled(page);
  const last = (await d.locator('.hb-cat').nth(2).boundingBox())!;
  await drag(page, d.getByRole('button', { name: '컴퓨터 순서 바꾸기' }), { x: last.x + last.width - 24, y: last.y + 30 });
  expect(await list()).toEqual(['영어', '교양', '컴퓨터']);
  await d.getByRole('button', { name: '교양', exact: true }).click();
  await d.getByLabel('카테고리 이름', { exact: true }).nth(1).fill('인문');
  await page.keyboard.press('Enter');
  await d.getByRole('radio', { name: '색 5' }).click();
  await shot(page, 'cats');
  await d.getByRole('button', { name: '지우기' }).click();
  await expect(d.locator('.hb-cat')).toHaveCount(2);
  await d.getByRole('button', { name: '되돌리기' }).click();
  await expect.poll(list).toEqual(['영어', '인문', '컴퓨터']);
  await expect(d).toHaveAttribute('data-same', 'yes');
  await page.reload();
  await expect(page.locator('.hb-label')).toHaveText([/영어/, /인문/, /컴퓨터/, /나누지 않은 책/]);
});

test('순서: 앞에 고정, 제목 순, 고정 위치에서 끌어 옮기기', async ({ page }) => {
  await shelve(page, TITLES.slice(0, 5));
  const s = await sheet(page, '한국사 정리');
  await s.getByRole('button', { name: '앞에 고정' }).click();
  await expect(s.getByRole('button', { name: '앞에 고정' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await settled(page);
  expect(await names(page)).toEqual(['한국사 정리', '운영체제', '영어 독해', '자료구조', '필수 단어']);
  const sort = async (name: string) => { await page.getByRole('button', { name: '보기와 순서' }).click(); await page.getByRole('radio', { name }).click(); };
  await sort('제목 순');
  await page.keyboard.press('Escape');
  await settled(page);
  expect(await names(page)).toEqual(['한국사 정리', '영어 독해', '운영체제', '자료구조', '필수 단어']);
  await sort('고정 위치');
  await page.getByRole('button', { name: '자리 옮기기' }).click();
  await settled(page);
  await shot(page, 'order');
  const to = (await book(page, '한국사 정리').boundingBox())!;
  await drag(page, book(page, '영어 독해'), { x: to.x + 60, y: to.y + 90 });
  await expect(page.getByTestId('reader')).toHaveCount(0);
  await book(page, '한국사 정리').press('ArrowRight'); // 키보드로도 옮긴다
  await page.goBack(); // 완료 대신 뒤로 가기
  await expect(page.getByRole('heading', { name: '책꾸' })).toBeVisible();
  await settled(page);
  const moved = await names(page);
  expect(moved.indexOf('영어 독해')).toBeLessThan(moved.indexOf('한국사 정리'));
  await page.reload();
  await expect(page.locator('.book')).toHaveCount(5);
  await settled(page);
  expect(await names(page)).toEqual(moved);
  expect(await titles(page)).toEqual(moved);
});

test('밀기: 책이 펼쳐지고, 덮거나 이어 읽거나 복습한다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() });
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  await home(page);
  const open = page.getByRole('dialog', { name: /펼친 책/ });
  const swipe = async () => {
    const cdp = await page.context().newCDPSession(page), b = (await page.locator('.book').first().boundingBox())!, y = b.y + 90;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 30, y }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x + 30 + i * 12, y: y + 3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(open).toBeVisible();
  };
  await swipe();
  await shot(page, 'opened');
  expect((await open.innerText()).replace(/\s+/g, ' ')).not.toMatch(/%|분|시간/); // 근거가 없는 숫자는 보이지 않는다
  await settled(page); // 크롬은 민 직후 0.3초 안의 누르기를 버린다
  await page.touchscreen.tap(200, 60);
  await expect(open).toHaveCount(0);
  await swipe();
  await open.getByRole('button', { name: '복습' }).click();
  await expect(page.getByRole('alert')).toContainText('아직 칠한 문장이 없어요');
  await swipe();
  await open.getByRole('button', { name: '이어 읽기' }).click();
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.getByRole('button', { name: '펜', exact: true }).click();
  // 「1번째 날.」과 다음 문장에 걸쳐 칠한다
  const word = (await sentence(page, '1번째').first().boundingBox())!;
  await page.mouse.move(word.x + 6, word.y + 10); await page.mouse.down(); await page.mouse.move(word.x + 90, word.y + 10, { steps: 6 }); await page.mouse.up();
  await page.getByRole('button', { name: '펜 놓기' }).click();
  await page.goBack();
  await home(page);
  await swipe();
  await open.getByRole('button', { name: '복습' }).click();
  await expect(page.getByTestId('review-left')).toHaveText('남은 문장 2');
});

test('꾸미기: 벽지와 소품을 바꾸면 남고, 소품을 모두 빼면 자리도 없어진다', async ({ page }) => {
  await shelve(page, TITLES.slice(0, 3));
  await page.getByRole('button', { name: '책장 꾸미기' }).click();
  await page.getByRole('radio', { name: '물방울' }).click();
  await page.getByRole('radio', { name: '밤' }).click();
  await page.getByRole('checkbox', { name: '머그잔' }).click();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2);
  await shot(page, 'deco');
  for (const p of ['머그잔', '고양이']) await page.getByRole('checkbox', { name: p }).click();
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.locator('.hb-props')).toBeHidden();
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-wall', '2');
  await expect(page.locator('.hb-props')).toBeHidden();
  for (const [width, height] of [[320, 640], [800, 1280], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await shot(page, 'night_' + width);
  }
});
