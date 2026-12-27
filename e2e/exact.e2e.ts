// 4단계 「정확하게」: 글자 고치기, 사진 비교, 쪽 더 넣기, PDF 다듬기
import { expect, test, type Locator, type Page } from '@playwright/test';
import { add, home, more, openBars } from './app';
import { fakeClaude, lines, photos, start } from './claude';
import { makePages } from './pdf';

const shot = async (page: Page, name: string) => { if (process.env.EXACT_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.EXACT_SHOT}_${name}.png` }); } };
/** 문장을 길게 누른다 */
async function hold(page: Page, s: Locator) {
  const box = (await s.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 8);
  await page.mouse.down();
  await expect(page.getByRole('button', { name: '고치기' })).toBeVisible();
  await page.mouse.up();
}
const sentence = (page: Page, text: string) => page.locator('.flow [data-s]', { hasText: text });
async function fix(page: Page, from: string, to: string) {
  await hold(page, sentence(page, from));
  await page.getByRole('button', { name: '고치기' }).click();
  await page.getByLabel('고칠 글자').fill(to);
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('글자 고치기: 사진을 보며 고치고, 형광펜이 남고, 되돌릴 수 있다 (B1·B2)', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 3);
  await hold(page, sentence(page, '2번째'));
  await page.getByRole('button', { name: '분홍 형광펜' }).click();
  await hold(page, sentence(page, '2번째'));
  await page.getByRole('button', { name: '고치기' }).click();
  await expect.poll(() => page.locator('.photo img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByLabel('고칠 글자')).toHaveValue('2번째로 읽은 쪽입니다.');
  await shot(page, 'edit');
  await page.getByLabel('고칠 글자').fill('고쳤다. 두 번째 쪽입니다.');
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => lines(page)).toEqual(['1번째로 읽은 쪽입니다.', '고쳤다.', '두 번째 쪽입니다.', '3번째로 읽은 쪽입니다.']);
  await expect(page.locator('.flow [data-mark=pink]')).toHaveText('고쳤다.');

  await page.reload(); // 저장됐다
  await page.getByRole('button', { name: /넣은 책, 3쪽/ }).click();
  await expect(sentence(page, '두 번째 쪽')).toBeVisible();
  await more(page, '원문 확인'); // 직접 고친 것은 경고하지 않는다
  await expect(page.getByTestId('verify')).toContainText('빠짐없이 들어 있어요');
  await expect(page.getByRole('dialog')).toContainText('직접 고친 1군데');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '인쇄');
  await expect(page.locator('.doc')).toContainText('두 번째 쪽입니다.');
  await expect(page.getByTestId('verify')).toHaveCount(0);
  await page.goBack();

  // 문장을 통째로 빼고, 고친 곳에서 되돌린다
  await fix(page, '1번째', '');
  await expect(sentence(page, '1번째')).toHaveCount(0);
  await more(page, '고친 곳 2군데');
  await shot(page, 'edits');
  await page.locator('.edited', { hasText: '1번째' }).getByRole('button', { name: '되돌리기' }).click();
  await expect(sentence(page, '1번째')).toBeVisible();
  await more(page, '고친 곳 1군데');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect.poll(async () => (await lines(page)).length).toBe(3);
  await expect(page.locator('.flow [data-mark=pink]')).toHaveText('2번째로 읽은 쪽입니다.');
});

test('교재 사진 보기와 지우기, 처음부터 안 남기기 (B2)', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 2);
  await more(page, '이 쪽 사진 보기');
  await expect(page.getByRole('dialog', { name: '1쪽 사진' }).locator('img')).toBeVisible();
  await page.getByRole('button', { name: '닫기' }).click();
  page.once('dialog', (d) => void d.accept());
  await more(page, '교재 사진 지우기');
  await page.getByRole('alert').click(); // 지웠다는 알림을 닫는다
  await openBars(page);
  await page.getByRole('button', { name: '더보기' }).click();
  await expect(page.getByRole('button', { name: '인쇄' })).toBeVisible();
  await expect(page.getByRole('button', { name: /사진/ })).toHaveCount(0);
  await page.getByRole('button', { name: '닫기' }).click();
  await page.goBack();
  await home(page);

  await add(page, 'photo', photos(1));
  await page.getByLabel('작은 사진을 남겨요').uncheck();
  await page.getByRole('button', { name: '글자 읽기 시작' }).click();
  await openBars(page);
  await page.getByRole('button', { name: '더보기' }).click();
  await expect(page.getByRole('button', { name: '인쇄' })).toBeVisible();
  await expect(page.getByRole('button', { name: /사진/ })).toHaveCount(0);
});

test('쪽 더 넣기: 순서를 바꿔 가운데에 넣어도 형광펜이 제자리 (C2)', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await start(page, 2);
  await hold(page, sentence(page, '2번째'));
  await page.getByRole('button', { name: '하늘 형광펜' }).click();
  await more(page, '쪽 더 넣기');
  await page.getByTestId('photo-input').setInputFiles(photos(2));
  await page.getByRole('button', { name: '1번째 사진을 뒤로' }).click();
  await expect(page.locator('.thumb img').first()).toHaveAttribute('alt', 'p2.png');
  await page.getByLabel('넣을 곳').selectOption({ label: '지금 읽는 1쪽 뒤' });
  await shot(page, 'add');
  await page.getByRole('button', { name: '글자 읽기 시작' }).click();
  await expect(page.getByRole('alert')).toContainText('2쪽을 더 넣었어요');
  expect((await lines(page)).map((t) => parseInt(t))).toEqual([1, 3, 4, 2]);
  await expect(page.locator('.flow [data-mark=blue]')).toHaveText('2번째로 읽은 쪽입니다.');
  await page.goBack();
  await expect(page.getByRole('button', { name: /넣은 책, 4쪽/ })).toBeVisible();
});

test('PDF: 머리글과 쪽 번호를 빼고, 다음 쪽으로 이어진 문장을 잇는다 (B3~B5)', async ({ page }) => {
  await page.goto('/');
  const long = 'Consistent hashing spreads the data across many nodes and it moves only';
  await add(page, 'pdf', { name: 'book.pdf', mimeType: 'application/pdf', buffer: makePages([1, 2, 3].map((n) => [
    ['Chapter 3 Distributed Systems', 760, 9], ...(n === 1 ? [['What is hashing?', 720, 20] as [string, number, number]] : []),
    [n === 1 ? 'The first page starts here with a full line of ordinary body text and it' : 'a few keys when a node joins.', 680], [`Page ${n} has one more paragraph.`, 640], [long, 600], [`- ${n + 10} -`, 30, 9],
  ])) });
  await expect(page.locator('.flow h2')).toHaveText('What is hashing?');
  await expect(page.locator('.flow')).not.toContainText('Chapter 3');
  await expect(page.locator('.flow')).not.toContainText('- 12 -');
  await expect(page.locator('.flow p', { hasText: 'it moves only a few keys when a node joins.' })).toHaveCount(2);
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('빠짐없이 들어 있어요');
  await expect(page.getByTestId('trimmed')).toContainText('반복되는 줄 6개를 뺐어요');
});

test('사진 책의 제목: 비워 두면 책 속 첫 제목 (C1)', async ({ page }) => {
  await fakeClaude(page, () => 'ok', '3.5 일관된 해싱');
  await start(page, 1);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: '3.5 일관된 해싱, 1쪽' })).toBeVisible();
});
