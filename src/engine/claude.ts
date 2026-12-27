// 유료 엔진: Claude API (설계 D2 — 출시 전 필수)
// 한 번 요청으로 세 가지를 받는다: 받아 적기(transcript), 칸(blocks), 해설(explanations).
// 받아 적기와 칸을 원문 대조(F8)로 서로 비교해, 꾸미면서 글자를 바꿨는지 잡는다 (설계 D8).
//
// ⚠ 혼자 쓰는 동안만: API 키를 이 기기 브라우저에 두고 직접 부른다. 출시 때는 중계 서버(M5)로 바꾼다.
// SDK·zod는 유료 엔진을 실제로 쓸 때만 불러온다 (무료 엔진 사용자의 앱 크기를 줄이려고)
import type Anthropic from '@anthropic-ai/sdk';
import type { Page } from './claudeSchema';
import { usageRecord, type ModelId } from '../domain/cost';
import type { Block } from '../domain/types';
import { EngineError, type Engine, type PageImage, type ReadResult } from './types';

const SYSTEM = `You turn a photo of a textbook page into structured data for a study app.
The app re-styles the page, so the original wording must stay exactly the same.

Rules:
- transcript and blocks must contain the same text, copied exactly as printed. Never fix typos, translate, summarize, reorder or reword.
- Skip text that is not part of this page's content: the neighbouring page visible at the edge, page numbers, running headers and footers, side tabs.
- Join lines that were only wrapped by the page width. Keep line breaks inside code and math.
- A boxed note or sidebar becomes kind "note". Program code becomes "code". Formulas or lines like "h(server0) = s0" become "math". For a figure, give only its caption as "figure".
- explanations: at most 3, in Korean, for the ideas a first-year student would find hardest on this page. Use plain words and a short example. If the page's own example looks inconsistent (for example, a note and its code give different results), point it out. Never put explanation text into transcript or blocks.`;

export interface ClaudeSettings {
  apiKey: string;
  model: ModelId;
}

/** 테스트에서 가짜 SDK를 넣을 수 있게 parse 함수만 받는다 */
type ParseFn = (params: Record<string, unknown>) => Promise<{
  model: string;
  stop_reason: string | null;
  parsed_output: Page | null;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
}>;

/** 테스트에서 바꿔 끼우는 부분 (가짜 API, 사진 변환) */
export interface ClaudeDeps {
  parse?: ParseFn;
  encode?: (page: PageImage) => Promise<string>;
}

export function createClaudeEngine(settings: ClaudeSettings, deps: ClaudeDeps = {}): Engine {
  const encode = deps.encode ?? toBase64Jpeg;
  const load = () => Promise.all([import('@anthropic-ai/sdk'), import('@anthropic-ai/sdk/helpers/beta/zod'), import('./claudeSchema')]);

  return {
    name: 'claude',
    label: `유료 엔진 (Claude ${settings.model.replace('claude-', '').replace(/-(\d)-(\d)$/, ' $1.$2')})`,
    canExplain: true,
    async read(page: PageImage, onProgress): Promise<ReadResult> {
      if (!settings.apiKey) throw new EngineError('설정에서 Claude API 키를 넣어 주세요.', { stop: true });
      onProgress?.(0.1, '사진 보내는 중');
      const data = await encode(page);
      onProgress?.(0.3, 'Claude가 읽는 중');
      const [{ default: SDK }, { betaZodOutputFormat }, { PageSchema }] = await load();
      const call: ParseFn = deps.parse ?? ((p) => {
        const client = new SDK({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
        return client.beta.messages.parse(p as never) as unknown as ReturnType<ParseFn>;
      });
      const params: Record<string, unknown> = {
        model: settings.model,
        max_tokens: 16000,
        output_config: { effort: 'medium', format: betaZodOutputFormat(PageSchema) },
        system: SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
          { type: 'text', text: '이 교재 페이지를 규칙대로 옮겨 주세요.' },
        ] }],
      };
      // 안전 분류기가 거절하면 서버가 다른 모델로 대신 답하게 한다 (Opus·Sonnet만 지원, Haiku는 없음)
      if (settings.model !== 'claude-haiku-5-5') {
        params.betas = ['server-side-fallback-2026-07-01'];
        params.fallbacks = 'default';
      }
      let res;
      try {
        res = await call(params);
      } catch (e) {
        throw apiError(e, SDK);
      }
      onProgress?.(1, '완료');
      const usage = usageRecord(res.model, res.usage);
      if (res.stop_reason === 'refusal') throw new EngineError('Claude가 이 페이지 처리를 거절했어요.', { usage });
      if (res.stop_reason === 'max_tokens') throw new EngineError('페이지가 너무 길어 답이 잘렸어요. 사진을 나눠 찍어 주세요.', { usage });
      const out = res.parsed_output;
      if (!out) throw new EngineError('Claude 답을 읽지 못했어요. 다시 시도해 주세요.', { usage });
      return {
        blocks: out.blocks.map(toBlock),
        original: out.transcript,
        explanations: out.explanations.filter((x) => x.afterBlock >= 0 && x.afterBlock < out.blocks.length),
        usage,
      };
    },
  };
}

export function toBlock(b: Page['blocks'][number]): Block {
  switch (b.kind) {
    case 'heading': return { kind: 'heading', level: (Math.min(3, Math.max(1, b.level)) as 1 | 2 | 3), text: b.text };
    case 'note': return { kind: 'note', title: b.title, text: b.text };
    case 'figure': return { kind: 'figure', caption: b.text };
    default: return { kind: b.kind, text: b.text };
  }
}

function apiError(e: unknown, Anthropic: typeof import('@anthropic-ai/sdk').default): EngineError {
  const stop = (message: string) => new EngineError(message, { stop: true });
  if (e instanceof Anthropic.AuthenticationError) return stop('API 키가 맞지 않아요. 설정에서 확인해 주세요.');
  if (e instanceof Anthropic.PermissionDeniedError) return stop('이 API 키로는 쓸 수 없는 모델이에요.');
  if (e instanceof Anthropic.RateLimitError) return stop('요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.');
  if (e instanceof Anthropic.BadRequestError) return /credit/i.test(e.message) ? stop('충전한 크레딧이 부족해요. Console에서 충전해 주세요.') : new EngineError('요청이 거절됐어요: ' + e.message);
  if (e instanceof Anthropic.APIConnectionError) return stop('인터넷 연결을 확인해 주세요.');
  if (e instanceof Anthropic.APIError) return stop('Claude API 오류: ' + e.message);
  return new EngineError(e instanceof Error ? e.message : 'Claude API 오류');
}

/** 사진을 긴 변 2,576px 이하 JPEG로 줄여 보낸다 (더 크면 어차피 API가 줄이고, 보내는 시간만 길어진다) */
async function toBase64Jpeg(page: PageImage): Promise<string> {
  const src = page instanceof Blob ? await createImageBitmap(page) : page;
  const scale = Math.min(1, 2576 / Math.max(src.width, src.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(src.width * scale);
  canvas.height = Math.round(src.height * scale);
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('사진 변환 실패'))), 'image/jpeg', 0.9));
  const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
  return url.slice(url.indexOf(',') + 1);
}
