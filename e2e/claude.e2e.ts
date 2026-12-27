import { expect, test } from '@playwright/test';
import { add, home, more, setting } from './app';

// 실제 API는 부르지 않는다: api.anthropic.com 요청을 가짜 답으로 바꿔치기한다
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const page1 = {
  transcript: '3.5 일관된 해싱\n모듈로 해싱은 나머지를 사용합니다.',
  blocks: [
    { kind: 'heading', level: 2, title: '', text: '3.5 일관된 해싱' },
    { kind: 'paragraph', level: 0, title: '', text: '모듈로 해싱은 나머지를 사용합니다.' },
  ],
  explanations: [{ afterBlock: 1, text: '17 % 5 = 2 처럼 나눗셈의 나머지예요.' }],
};

test('유료 엔진: 설정 → 사진 → 칸·해설·원문 대조·비용 (M4)', async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  let headers: Record<string, string> = {};
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    body = route.request().postDataJSON();
    headers = await route.request().allHeaders();
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5',
        content: [{ type: 'text', text: JSON.stringify(page1) }],
        stop_reason: 'end_turn', stop_sequence: null,
        usage: { input_tokens: 6300, output_tokens: 2200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      }),
    });
  });

  await page.goto('/');
  await setting(page, '사진 읽기');
  await expect(page.getByLabel('Claude API 키')).toBeHidden(); // 유료를 고를 때만 나온다
  await page.getByRole('radio', { name: '유료' }).click();
  await page.getByLabel('모델').selectOption('claude-sonnet-5-5');
  await page.getByLabel('Claude API 키').fill('sk-ant-test');
  await page.getByRole('button', { name: '뒤로' }).click();
  await home(page);

  await add(page, 'photo', { name: 'p1.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: '글자 읽기 시작' }).click();
  await page.getByRole('button', { name: '풀이' }).click();
  await expect(page.getByRole('dialog', { name: '쉽게 풀어보기 (원문 아님)' })).toContainText('나눗셈의 나머지');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('빠짐없이 들어 있어요');
  await expect(page.getByTestId('doc-cost')).toContainText('약 50원');
  await page.getByRole('button', { name: '닫기' }).click();
  await more(page, '인쇄');
  await expect(page.locator('.doc h2')).toContainText('일관된 해싱');
  await expect(page.locator('.doc .explain')).toContainText('나눗셈의 나머지');
  await expect(page.getByTestId('verify')).toHaveCount(0); // 원문과 다를 때만 알린다
  if (process.env.CLAUDE_SHOT) await page.screenshot({ path: process.env.CLAUDE_SHOT, fullPage: true });

  // SDK 1.23은 키를 authorization 헤더로 보낸다. 브라우저 직접 호출 표시도 확인
  expect(headers['authorization'] ?? headers['x-api-key']).toContain('sk-ant-test');
  expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
  expect(body!['model']).toBe('claude-sonnet-5-5');
  expect(body!['fallbacks']).toBe('default');

  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack(); // 갤럭시 뒤로 가기
  await home(page);
  await setting(page, '사진 읽기');
  await expect(page.getByTestId('total-cost')).toContainText('1쪽');
});

test('유료 엔진: 키가 없으면 안내 (M4)', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('engine', 'claude'));
  await page.reload();
  await add(page, 'photo', { name: 'p1.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: '글자 읽기 시작' }).click();
  await expect(page.getByRole('alert')).toContainText('API 키를 넣어 주세요');
});
