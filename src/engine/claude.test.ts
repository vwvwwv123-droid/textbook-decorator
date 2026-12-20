import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { createClaudeEngine } from './claude';

const page = {} as HTMLCanvasElement;
const encode = async () => 'BASE64';
const ok = {
  model: 'claude-sonnet-5-5',
  stop_reason: 'end_turn',
  usage: { input_tokens: 6300, output_tokens: 2200 },
  parsed_output: {
    transcript: '3.5 일관된 해싱\n일관된 해싱은 방식입니다.',
    blocks: [
      { kind: 'heading' as const, level: 2, title: '', text: '3.5 일관된 해싱' },
      { kind: 'paragraph' as const, level: 0, title: '', text: '일관된 해싱은 방식입니다.' },
      { kind: 'note' as const, level: 0, title: '옮긴이 노트', text: '모듈로 해싱이란' },
      { kind: 'figure' as const, level: 0, title: '', text: '그림 3-10' },
    ],
    explanations: [{ afterBlock: 1, text: '쉽게 말하면…' }, { afterBlock: 9, text: '범위 밖' }],
  },
};

describe('유료 엔진 (M4)', () => {
  it('답을 칸·원문·해설·비용으로 바꾸고, 범위 밖 해설은 버린다', async () => {
    const engine = createClaudeEngine({ apiKey: 'k', model: 'claude-sonnet-5-5' }, { parse: vi.fn().mockResolvedValue(ok), encode });
    const r = await engine.read(page);
    expect(r.blocks).toEqual([
      { kind: 'heading', level: 2, text: '3.5 일관된 해싱' },
      { kind: 'paragraph', text: '일관된 해싱은 방식입니다.' },
      { kind: 'note', title: '옮긴이 노트', text: '모듈로 해싱이란' },
      { kind: 'figure', caption: '그림 3-10' },
    ]);
    expect(r.original).toBe(ok.parsed_output.transcript);
    expect(r.explanations).toEqual([{ afterBlock: 1, text: '쉽게 말하면…' }]);
    expect(r.usage?.usd).toBeCloseTo(0.0346, 6);
  });

  it('요청: 사진·구조화 출력, Opus·Sonnet은 대체 모델(fallbacks) 켬, Haiku는 끔', async () => {
    const parse = vi.fn().mockResolvedValue(ok);
    await createClaudeEngine({ apiKey: 'k', model: 'claude-opus-5-5' }, { parse, encode }).read(page);
    const p = parse.mock.calls[0]![0];
    expect(p.model).toBe('claude-opus-5-5');
    expect(p.fallbacks).toBe('default');
    expect(p.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(JSON.stringify(p.messages)).toContain('BASE64');
    expect(p.output_config.effort).toBe('medium');

    parse.mockClear();
    await createClaudeEngine({ apiKey: 'k', model: 'claude-haiku-5-5' }, { parse, encode }).read(page);
    expect(parse.mock.calls[0]![0].fallbacks).toBeUndefined();
  });

  it('키가 없으면 부르지 않고 안내', async () => {
    const parse = vi.fn();
    await expect(createClaudeEngine({ apiKey: '', model: 'claude-haiku-5-5' }, { parse, encode }).read(page)).rejects.toThrow('API 키');
    expect(parse).not.toHaveBeenCalled();
  });

  it('거절·잘림·읽기 실패는 한국어 안내', async () => {
    const run = (res: object) => createClaudeEngine({ apiKey: 'k', model: 'claude-sonnet-5-5' }, { parse: vi.fn().mockResolvedValue({ ...ok, ...res }), encode }).read(page);
    await expect(run({ stop_reason: 'refusal' })).rejects.toThrow('거절');
    await expect(run({ stop_reason: 'max_tokens' })).rejects.toThrow('잘렸어요');
    await expect(run({ parsed_output: null })).rejects.toThrow('읽지 못했어요');
  });

  it('API 오류(키 틀림)는 한국어 안내', async () => {
    const err = new Anthropic.AuthenticationError(401, { type: 'error' }, 'invalid x-api-key', new Headers());
    const engine = createClaudeEngine({ apiKey: 'bad', model: 'claude-sonnet-5-5' }, { parse: vi.fn().mockRejectedValue(err), encode });
    await expect(engine.read(page)).rejects.toThrow('API 키가 맞지 않아요');
  });
});
