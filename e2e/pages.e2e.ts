// 쪽마다 저장 (점검 보고서 3단계): 한 장이 실패해도 나머지는 남고, 옛 책이 그대로 열린다
import { expect, test, type Page } from '@playwright/test';
import { add, home, more, openBars, setting } from './app';
import { makePdf } from './pdf';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i + 1}.png`, mimeType: 'image/png', buffer: PNG }));
const shot = async (page: Page, name: string) => { if (process.env.PAGES_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.PAGES_SHOT}_${name}.png` }); } };

type Answer = 'ok' | 'refusal' | 'bad-key';
/** 가짜 Claude. 부른 순서(1부터)마다 답을 정한다. 문장에는 몇 번째 요청인지 적힌다 */
async function fakeClaude(page: Page, answer: (n: number) => Answer | Promise<Answer>) {
  const calls = { n: 0 };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const n = ++calls.n, kind = await answer(n), text = `${n}번째로 읽은 쪽입니다.`;
    if (kind === 'bad-key') return route.fulfill({ status: 401, headers: cors, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid' } }) });
    await route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({
      id: 'msg_' + n, type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_sequence: null, stop_reason: kind === 'ok' ? 'end_turn' : 'refusal',
      content: kind === 'ok' ? [{ type: 'text', text: JSON.stringify({ transcript: text, blocks: [{ kind: 'paragraph', level: 0, title: '', text }], explanations: [{ afterBlock: 0, text: `${n}번 풀이` }] }) }] : [],
      usage: { input_tokens: 6300, output_tokens: 2200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    }) });
  });
  await page.addInitScript(() => { localStorage.setItem('engine', 'claude'); localStorage.setItem('claudeApiKey', 'sk-ant-test'); localStorage.setItem('claudeModel', 'claude-sonnet-5-5'); });
  await page.goto('/');
  return calls;
}
const start = async (page: Page, n: number) => { await add(page, 'photo', photos(n)); await page.getByRole('button', { name: '글자 읽기 시작' }).click(); };
const lines = (page: Page) => page.locator('.flow [data-s]').allInnerTexts();
/** 기기에 남은 그림·사진 수 */
const rows = (page: Page, table: 'images' | 'marks') => page.evaluate((t) => new Promise<number>((res) => { const r = indexedDB.open('textbook-decorator'); r.onsuccess = () => { r.result.transaction(t).objectStore(t).count().onsuccess = (e) => { r.result.close(); res((e.target as IDBRequest<number>).result); }; }; }), table);
const images = (page: Page) => rows(page, 'images');

test('사진 10장 중 9번째가 실패해도 9장이 남고, 그 쪽만 다시 읽는다', async ({ page }) => {
  const calls = await fakeClaude(page, (n) => (n === 9 ? 'refusal' : 'ok'));
  await start(page, 10);
  await expect(page.getByRole('alert')).toContainText('9쪽을 읽지 못했어요. 나머지는 저장했어요. Claude가 이 페이지 처리를 거절했어요.');
  await expect(page.locator('.r-gap')).toContainText('9쪽을 아직 읽지 못했어요');
  expect(await lines(page)).toHaveLength(9);
  expect(await images(page)).toBe(1); // 못 읽은 쪽의 사진만 남는다
  await shot(page, 'gap');

  // 빠진 쪽 뒤의 문장을 칠한다
  const last = page.locator('.flow [data-s]').last(), box = (await last.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 8);
  await page.mouse.down();
  await expect(page.getByRole('button', { name: '분홍 형광펜' })).toBeVisible();
  await page.mouse.up();
  await page.getByRole('button', { name: '분홍 형광펜' }).click();
  await expect(page.locator('.flow [data-mark=pink]')).toHaveText('10번째로 읽은 쪽입니다.');

  await expect.poll(() => rows(page, 'marks')).toBe(1); // 저장이 끝난 뒤
  await page.reload(); // 앱을 껐다 켜도 이어진다
  await page.getByRole('button', { name: /p1, 10쪽/ }).click();
  await page.locator('.r-gap button').click();
  await expect(page.getByRole('dialog')).toContainText('비용이 들어요');
  await shot(page, 'sheet');
  await page.getByRole('button', { name: '다시 읽기 (1쪽)' }).click();
  await expect(page.locator('.r-gap')).toHaveCount(0);
  await expect(page.locator('.flow')).toContainText('11번째로 읽은');
  expect(calls.n).toBe(11);
  expect((await lines(page)).map((t) => parseInt(t))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 11, 10]);
  await expect(page.locator('.flow [data-mark=pink]')).toHaveText('10번째로 읽은 쪽입니다.'); // 형광펜은 제자리
  expect(await images(page)).toBe(0);
  await page.goBack();
  await home(page);
  await setting(page, '사진 읽기');
  await expect(page.getByTestId('total-cost')).toContainText('11쪽'); // 거절당한 요청의 비용도 센다
});

test('못 읽은 쪽 빼기', async ({ page }) => {
  await fakeClaude(page, (n) => (n === 2 ? 'refusal' : 'ok'));
  await start(page, 3);
  await page.getByRole('alert').click(); // 알림을 눌러 닫는다
  await more(page, '못 읽은 1쪽');
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: '2쪽 빼기' }).click();
  await expect(page.locator('.r-gap')).toHaveCount(0);
  await expect.poll(() => images(page)).toBe(0);
  await page.goBack();
  await expect(page.getByRole('button', { name: /p1, 2쪽/ })).toBeVisible();
});

test('취소하면 읽던 쪽까지 저장하고 멈추고, 이어서 읽을 수 있다', async ({ page }) => {
  let release = () => {};
  const third = new Promise<void>((r) => { release = r; });
  const calls = await fakeClaude(page, async (n): Promise<Answer> => { if (n === 3) await third; return 'ok'; });
  await start(page, 5);
  await expect(page.getByText('3/5쪽')).toBeVisible();
  await shot(page, 'reading');
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByText('멈추는 중')).toBeVisible();
  release();
  await expect(page.getByRole('alert')).toContainText('멈췄어요. 읽은 쪽은 저장했고, 4~5쪽은');
  expect(await lines(page)).toHaveLength(3); // 돈이 든 3번째 답을 버리지 않는다
  expect(calls.n).toBe(3);
  await page.locator('.r-gap button').click();
  await page.getByRole('button', { name: '다시 읽기 (2쪽)' }).click();
  await expect.poll(async () => (await lines(page)).map((t) => parseInt(t))).toEqual([1, 2, 3, 4, 5]);
  await expect(page.locator('.r-gap')).toHaveCount(0);
});

test('모든 쪽이 똑같이 실패할 문제면 바로 멈추고, 빈 책을 남기지 않는다', async ({ page }) => {
  const calls = await fakeClaude(page, () => 'bad-key');
  await start(page, 5);
  await expect(page.getByRole('alert')).toContainText('API 키가 맞지 않아요');
  expect(calls.n).toBe(1);
  await expect(page.getByText('아직 넣은 교재가 없어요')).toBeVisible();
  expect(await images(page)).toBe(0);
});

test('읽는 중에 앱이 꺼져도 책장에서 이어서 읽는다', async ({ page }) => {
  let hang = true;
  await fakeClaude(page, async (): Promise<Answer> => { if (hang) await new Promise(() => {}); return 'ok'; });
  await start(page, 2);
  await expect(page.getByText('1/2쪽')).toBeVisible();
  hang = false;
  await page.reload();
  await page.getByRole('button', { name: /p1, 2쪽/ }).click();
  await expect(page.getByText('아직 읽은 쪽이 없어요')).toBeVisible();
  await page.getByRole('button', { name: '이어서 읽기 (2쪽)' }).click();
  await page.getByRole('button', { name: '다시 읽기 (2쪽)' }).click();
  await expect(page.getByTestId('reader')).toBeVisible();
  expect(await lines(page)).toHaveLength(2);
});

test('스캔 PDF를 유료로 읽으면 풀이와 비용이 남는다', async ({ page }) => {
  await fakeClaude(page, () => 'ok');
  await add(page, 'pdf', { name: 'scan.pdf', mimeType: 'application/pdf', buffer: makePdf([]) });
  await page.getByRole('button', { name: '풀이' }).click();
  await expect(page.getByRole('dialog')).toContainText('1번 풀이');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '원문 확인');
  await expect(page.getByTestId('doc-cost')).toContainText('약 50원');
});

test('옛 저장소의 책이 그대로 열린다: 글·그림·형광펜·읽던 곳·표지·테마', async ({ page }) => {
  // 앱이 열리기 전에 옛 모양(1판)으로 책을 넣어 둔다
  await page.route('**/seed', (r) => r.fulfill({ contentType: 'text/html', body: '<p>seed</p>' }));
  await page.goto('/seed');
  await page.evaluate(() => new Promise<void>((res) => {
    const text = '작은 가게의 하루는 문을 여는 소리로 시작합니다. 주인은 어제 남은 빵의 수를 셉니다.';
    const image = new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], { type: 'image/png' });
    const blocks = [{ kind: 'heading', level: 1, text: '아침' }, ...Array.from({ length: 30 }, () => ({ kind: 'paragraph', text })), { kind: 'heading', level: 1, text: '저녁' }, { kind: 'figure', caption: '', image }, { kind: 'paragraph', text: '불을 끕니다.' }];
    const r = indexedDB.open('textbook-decorator', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    r.onsuccess = () => {
      const tx = r.result.transaction('docs', 'readwrite');
      tx.objectStore('docs').put({ id: 'old1', title: '옛 책', createdAt: '2026-12-23T00:00:00Z', source: 'epub', engine: 'free', pages: 2, blocks, explanations: [], theme: 'warm',
        originalText: blocks.map((x) => ('text' in x ? x.text : '')).join('\n'), marks: { '20:1': 'blue' }, chapters: [{ block: 0, title: '아침' }, { block: 31, title: '저녁' }], cover: { bg: '#f0432b', pop: '#ffffff', style: 'half', pic: 'none' } });
      localStorage.setItem('place:old1', '20:0');
      tx.oncomplete = () => { r.result.close(); res(); };
    };
  }));
  await page.goto('/');
  const book = page.getByRole('button', { name: '옛 책, 2장' });
  expect(await book.locator('.cover').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(240, 67, 43)');
  await book.click();
  await expect(page.locator('.flow [data-mark=blue]')).toHaveText('주인은 어제 남은 빵의 수를 셉니다.');
  await expect(page.locator('.flow [data-mark=blue]')).toBeInViewport(); // 읽던 곳에서 열린다
  await expect(page.locator('.r-gap')).toHaveCount(0);
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('원문과 같아요');
  await page.getByRole('button', { name: '닫기' }).click();
  await openBars(page);
  await page.getByRole('button', { name: '목차' }).click();
  await page.getByRole('button', { name: '저녁' }).click();
  await expect.poll(() => page.locator('.flow img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1);
  await more(page, '인쇄');
  await expect(page.getByTestId('paper')).toHaveAttribute('data-theme', 'warm');
});
