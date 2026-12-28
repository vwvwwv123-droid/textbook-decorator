// 5단계 「공부 기능」: 책장 순서, 길게 누르기 판, 찾기, 메모, 복습
import { expect, test, type Page } from '@playwright/test';
import { add, hold, home, more, openBars, sentence } from './app';
import { fakeClaude, start } from './claude';
import { makeEpub } from './epub';

const shot = async (page: Page, name: string) => { if (process.env.STUDY_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.STUDY_SHOT}_${name}.png` }); } };
const EPUB = { name: 'bread.epub', mimeType: 'application/epub+zip', buffer: makeEpub() };
const tool = async (page: Page, name: string) => { await openBars(page); await page.getByRole('button', { name, exact: true }).click(); };

test('책장: 읽은 책이 앞으로 온다. 길게 눌러 제목 바꾸기·지우기 (C3·C4)', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await add(page, 'epub', EPUB);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.goBack();
  await expect(page.getByRole('button', { name: '빵집의 숫자, 2장', exact: true })).toBeVisible();
  await start(page, 1);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  const titles = page.locator('.book-title');
  await expect(titles.first()).toContainText('넣은 책');
  await expect(page.getByRole('button', { name: /넣은 책, 1쪽$/ })).toBeVisible();
  await page.getByRole('button', { name: /빵집의 숫자/ }).click();
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  await expect(titles.first()).toHaveText('빵집의 숫자');
  await shot(page, 'shelf');

  await page.getByRole('button', { name: /넣은 책/ }).click({ button: 'right' });
  await page.getByRole('button', { name: '제목', exact: true }).click();
  await page.getByLabel('책 제목').fill('시험 범위');
  await shot(page, 'book');
  await page.keyboard.press('Enter');
  await expect(page.locator('.hb-name')).toHaveText('시험 범위');
  await page.getByRole('button', { name: '닫기' }).click();
  const renamed = page.getByRole('button', { name: /시험 범위, 1쪽/ });
  await expect(renamed).toBeVisible();
  await renamed.click({ button: 'right' });
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: '책 지우기' }).click();
  await expect(renamed).toHaveCount(0);
  await expect(page.getByRole('button', { name: /빵집의 숫자/ })).toBeVisible();
});

test('찾기: 띄어쓰기가 달라도 찾고, 누르면 그 문장으로 간다', async ({ page }) => {
  await page.goto('/');
  await add(page, 'epub', EPUB);
  await tool(page, '찾기');
  await page.getByLabel('찾을 말').fill('없는말입니다');
  await expect(page.getByText('이 책에 없는 말이에요')).toBeVisible();
  await page.getByLabel('찾을 말').fill('빵세개');
  await expect(page.locator('.hit mark').first()).toHaveText('빵 세 개');
  await shot(page, 'search');
  await page.locator('.hit').first().click();
  await expect(page.locator('.flow .flash')).toBeInViewport(); // 다른 장이어도 그 쪽이 열린다
  await expect(page.locator('.flow .flash')).toContainText('빵 세 개');
});

test('메모: 형광펜과 따로 달고, 고쳐도 따라가고, 다시 열어도 남는다', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 3);
  await hold(page, sentence(page, '2번째'));
  await shot(page, 'pop');
  await page.getByRole('button', { name: '메모' }).click();
  await page.getByRole('textbox', { name: '메모' }).fill('시험에 나옴');
  await shot(page, 'memo');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('.flow .r-memo')).toHaveCount(1);
  await expect(page.locator('.flow [data-mark]')).toHaveCount(0);

  await hold(page, sentence(page, '2번째'));
  await page.getByRole('button', { name: '고치기' }).click();
  await page.getByLabel('고칠 글자').fill('새 문장이다. 고친 쪽입니다.');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(sentence(page, '고친 쪽')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /넣은 책, 3쪽/ }).click();
  await page.locator('.flow .r-memo').click();
  await expect(page.getByRole('textbox', { name: '메모' })).toHaveValue('시험에 나옴');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '내 표시');
  await expect(page.getByRole('dialog')).toContainText('시험에 나옴');
  await expect(page.getByRole('button', { name: /복습/ })).toHaveCount(0); // 칠한 문장이 없다
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '원문 확인'); // 메모는 글을 바꾸지 않는다
  await expect(page.getByTestId('verify')).toContainText('빠짐없이');
  await page.getByRole('button', { name: '닫기' }).click();
  await openBars(page);
  await page.getByTestId('reader').evaluate((e) => e.classList.remove('open'));
  await page.locator('.flow .r-memo').click();
  await page.getByRole('button', { name: '메모 지우기' }).click();
  await expect(page.locator('.flow .r-memo')).toHaveCount(0);
});

test('복습: 낱말을 가리고, 「다시 볼래요」는 뒤에 또 나온다', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 2);
  for (const n of ['1번째', '2번째']) {
    await hold(page, sentence(page, n));
    await page.getByRole('button', { name: '노랑 형광펜' }).click();
    await expect(page.locator('.flow [data-mark]', { hasText: n })).toHaveCount(1);
  }
  await more(page, '내 표시');
  await shot(page, 'marks');
  await page.getByRole('button', { name: '칠한 문장으로 복습 (2)' }).click();
  const left = page.getByTestId('review-left');
  await expect(left).toHaveText('남은 문장 2');
  await expect(page.locator('.blank').first()).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await shot(page, 'review');
  await page.getByRole('button', { name: '모두 보기' }).click();
  await expect(page.locator('.blank').first()).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await shot(page, 'review2');
  await page.getByRole('button', { name: '다시 볼래요' }).click();
  await expect(left).toHaveText('남은 문장 2');
  for (let i = 0; i < 2; i++) {
    for (const b of await page.locator('.blank').all()) await b.click(); // 하나씩 눌러도 된다
    await page.getByRole('button', { name: '알겠어요' }).click();
  }
  await expect(page.getByRole('dialog')).toContainText('2문장을 모두 떠올렸어요');
  await expect(page.getByRole('dialog')).toContainText('다시 본 횟수: 1번');
  await page.getByRole('button', { name: '끝내기' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await home(page);
});
