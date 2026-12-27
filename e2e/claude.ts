// 가짜 Claude API로 사진 책 만들기
import type { Page } from '@playwright/test';
import { add } from './app';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i + 1}.png`, mimeType: 'image/png', buffer: PNG }));

export type Answer = 'ok' | 'refusal' | 'bad-key';
/** 가짜 Claude. 부른 순서(1부터)마다 답을 정한다. 문장에는 몇 번째 요청인지 적힌다 */
export async function fakeClaude(page: Page, answer: (n: number) => Answer | Promise<Answer>, heading?: string) {
  const calls = { n: 0 };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const n = ++calls.n, kind = await answer(n), text = `${n}번째로 읽은 쪽입니다.`;
    if (kind === 'bad-key') return route.fulfill({ status: 401, headers: cors, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid' } }) });
    await route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({
      id: 'msg_' + n, type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_sequence: null, stop_reason: kind === 'ok' ? 'end_turn' : 'refusal',
      content: kind === 'ok' ? [{ type: 'text', text: JSON.stringify({ transcript: heading ? heading + '\n' + text : text, blocks: [...(heading ? [{ kind: 'heading', level: 2, title: '', text: heading }] : []), { kind: 'paragraph', level: 0, title: '', text }], explanations: [{ afterBlock: 0, text: `${n}번 풀이` }] }) }] : [],
      usage: { input_tokens: 6300, output_tokens: 2200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    }) });
  });
  await page.addInitScript(() => { localStorage.setItem('engine', 'claude'); localStorage.setItem('claudeApiKey', 'sk-ant-test'); localStorage.setItem('claudeModel', 'claude-sonnet-5-5'); });
  await page.goto('/');
  return calls;
}
export const start = async (page: Page, n: number) => { await add(page, 'photo', photos(n)); await page.getByRole('button', { name: '글자 읽기 시작' }).click(); };
export const lines = (page: Page) => page.locator('.flow [data-s]').allInnerTexts();
