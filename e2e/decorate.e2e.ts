// 펜(낱말 표시), 편집 화면, 본문 꾸미기
import { expect, test, type Locator, type Page } from '@playwright/test';
import { add, more } from './app';
import { fakeClaude, start } from './claude';
import { makeEpub } from './epub';

const EPUB = { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() };
const shot = async (page: Page, name: string) => { if (process.env.DECO_SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.DECO_SHOT}_${name}.png` }); } };
/** 글자의 화면 자리 */
const spot = (s: Locator, word: string) => s.evaluate((el, w) => {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const i = n.textContent!.indexOf(w);
    if (i < 0) continue;
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length);
    const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }
  throw new Error('글자가 없다: ' + w);
}, word);
const rub = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); };
const open = async (page: Page) => { await page.goto('/'); await add(page, 'epub', EPUB); await expect(page.getByTestId('reader')).toBeVisible(); await page.evaluate(() => document.fonts.ready); };

test('펜: 문지른 낱말만 칠하고, 겹쳐 긋고, 지우고, 다시 열어도 남는다', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '펜', exact: true }).click();
  const s = page.locator('.flow .s').nth(1), text = await s.innerText();
  await rub(page, await spot(s, '작은'), await spot(s, '하루는'));
  await expect(s.locator('.pen[data-hl=yellow]')).toHaveText('작은 가게의 하루는');
  await page.getByRole('radio', { name: '밑줄' }).click();
  await page.getByRole('radio', { name: '펜 색 분홍' }).click();
  await rub(page, await spot(s, '가게의'), await spot(s, '가게의'));
  await expect(s.locator('.pen[data-ul=pink][data-hl=yellow]')).toHaveText('가게의');
  await page.getByRole('radio', { name: '물결' }).click();
  // 두 문장에 걸쳐
  await rub(page, await spot(page.locator('.flow .s').nth(2), '오늘'), await spot(page.locator('.flow .s').nth(3), '너무'));
  await expect(page.locator('.pen[data-wave=pink]')).toHaveCount(2);
  await page.getByRole('radio', { name: '별표' }).click();
  await rub(page, await spot(page.locator('.flow .s').nth(4), '날마다'), await spot(page.locator('.flow .s').nth(4), '날마다'));
  await expect(page.locator('.pen[data-star=pink]')).toHaveText('날마다');
  await shot(page, 'pen');
  await page.getByRole('radio', { name: '지우개' }).click();
  await rub(page, await spot(s, '작은'), await spot(s, '작은'));
  await expect(s.locator('.pen').first()).toHaveText('가게의');
  expect(await s.innerText()).toBe(text); // 글자는 그대로
  const before = await page.getByTestId('page-count').innerText();
  await page.getByRole('button', { name: '다음 쪽으로' }).click();
  expect(await page.getByTestId('page-count').innerText()).not.toBe(before);
  await page.getByRole('button', { name: '펜 놓기' }).click();
  await page.reload();
  await page.getByRole('button', { name: /빵집의 숫자/ }).click();
  await expect(page.locator('.flow .pen[data-ul=pink]')).toHaveText('가게의');
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('원문과 같아요');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '내 표시');
  await expect(page.getByRole('dialog').locator('.pen[data-ul=pink]')).toHaveText('가게의');
  await expect(page.getByRole('button', { name: /칠한 문장으로 복습/ })).toBeVisible();
});

test('편집: 글 넣기, 고치기, 모양, 순서, 지우기, 되돌리기. 뒤로 가도 저장된다', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 2);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.getByRole('button', { name: '편집' }).click();
  const cells = page.getByLabel('글 칸'), tools = page.getByRole('toolbar', { name: '편집 도구' });
  const count = await cells.count(), first = await cells.first().inputValue();
  await page.getByRole('button', { name: '여기에 글 넣기' }).nth(1).click();
  await expect(cells.nth(1)).toBeFocused();
  await page.keyboard.type('시험에 나온다. 꼭 외우기.');
  await shot(page, 'edit');
  await tools.getByRole('button', { name: /모양/ }).click(); // 본문 → 제목
  await tools.getByRole('button', { name: /모양/ }).click(); // 제목 → 상자
  await tools.getByRole('button', { name: '위로' }).click();
  await expect(cells.first()).toHaveValue('시험에 나온다. 꼭 외우기.');
  await tools.getByRole('button', { name: '삭제' }).click();
  await expect(cells).toHaveCount(count);
  await tools.getByRole('button', { name: '되돌리기' }).click();
  await expect(cells).toHaveCount(count + 1);
  await cells.nth(1).fill(first + ' 덧붙임.');
  await page.goBack(); // 완료를 누르지 않고 뒤로
  await expect(page.getByTestId('reader')).toBeVisible();
  await expect(page.locator('.flow .r-note.mine')).toContainText('시험에 나온다');
  await shot(page, 'edited');
  await page.reload();
  await page.locator('.book').first().click();
  await expect(page.locator('.flow .r-note.mine')).toContainText('꼭 외우기');
  await expect(page.locator('.flow')).toContainText('덧붙임.');
  await more(page, '원문 확인'); // 직접 쓴 글과 고친 글은 원문 대조에 걸리지 않는다
  await expect(page.getByTestId('verify')).toContainText('빠짐없이');
  await page.getByRole('button', { name: '닫기' }).click();
  // 교재 글을 지우면 고친 곳에서 되돌릴 수 있다
  await page.getByRole('button', { name: '편집' }).click();
  await cells.nth(1).click();
  await tools.getByRole('button', { name: '삭제' }).click();
  await page.getByRole('button', { name: '완료' }).click();
  await expect(page.locator('.flow')).not.toContainText('덧붙임.');
  await more(page, '고친 곳 1군데');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('.flow')).toContainText(first.slice(0, 6));
});

test('꾸미기: 책마다 따로 기억하고, 줄 종이에서 글이 줄에 맞는다', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByRole('radio', { name: '손글씨' }).click();
  await shot(page, 'look1');
  await page.getByRole('tab', { name: '종이' }).click();
  await page.getByRole('radio', { name: '종이' }).click();
  await page.getByRole('radio', { name: '줄' }).click();
  await shot(page, 'look2');
  await page.getByRole('tab', { name: '제목' }).click();
  await page.getByRole('radio', { name: '테이프' }).click();
  await page.getByRole('radio', { name: '빨강' }).click();
  await page.getByRole('button', { name: '닫기' }).click();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'look3');
  const off = await page.evaluate(() => {
    const step = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--r-step')), top = document.querySelector('.flow')!.getBoundingClientRect().top;
    return [...document.querySelectorAll('.flow p')].map((p) => ((p.getClientRects()[0]!.top - top) / step) % 1).map((x) => Math.min(x, 1 - x));
  });
  expect(Math.max(...off)).toBeLessThan(0.03);
  await page.goBack();
  await add(page, 'epub', { ...EPUB, name: 'two.epub' });
  await expect(page.getByTestId('reader')).toHaveAttribute('data-pattern', 'none');
  await page.goBack();
  await page.locator('.book').nth(1).click();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-pattern', 'line');
  await expect(page.getByTestId('reader')).toHaveAttribute('data-head', 'tape');
});
