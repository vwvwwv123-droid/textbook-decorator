import { describe, expect, it } from 'vitest';
import { contrast, PAPERS, sentenceParts, SHELF_COLORS, shelfLook, splitSections, toc } from './reading';
import type { Block } from './types';

const head = (text: string, level: 1 | 2 | 3 = 2): Block => ({ kind: 'heading', level, text });
const para = (text = '글'): Block => ({ kind: 'paragraph', text });

describe('읽기 화면 규칙', () => {
  it('가장 큰 제목마다 나누고, 제목 앞의 글도 빼먹지 않는다', () => {
    const blocks = [para(), head('1 가'), para(), head('1.1.1 나', 3), para(), head('2 다'), para()];
    expect(splitSections({ blocks }).map((s) => [s.from, s.to, s.title])).toEqual([[0, 1, ''], [1, 5, '1 가'], [5, 7, '2 다']]);
    expect(toc({ blocks }).map((t) => t.block)).toEqual([1, 3, 5]);
  });
  it('제목이 없어도, 아주 길어도 모든 칸이 한 번씩 들어간다', () => {
    const blocks = Array.from({ length: 620 }, () => para());
    const s = splitSections({ blocks });
    expect(s.length).toBe(3);
    expect(s.reduce((n, x) => n + x.to - x.from, 0)).toBe(620);
  });
  it('전자책은 장 정보를 쓴다', () => {
    const blocks = [para(), para(), para()];
    expect(splitSections({ blocks, chapters: [{ block: 0, title: '하나' }, { block: 2, title: '둘' }] }).map((s) => s.title)).toEqual(['하나', '둘']);
  });
  it('문장을 나눠도 이어 붙이면 원문 그대로', () => {
    const text = '3.5절을 보자. "정말?" 그렇다!  끝';
    expect(sentenceParts(text)).toHaveLength(4);
    expect(sentenceParts(text).join('')).toBe(text);
  });
  it('모든 배경에서 글자가 읽힌다', () => {
    for (const p of PAPERS) { expect(contrast(p.bg, p.ink)).toBeGreaterThan(7); expect(contrast(p.bg, p.muted)).toBeGreaterThan(4.5); }
    for (const c of [...SHELF_COLORS.map((x) => x.bg), '#808080', '#ff0000']) expect(contrast(c, shelfLook(c).ink)).toBeGreaterThan(3.9);
  });
});
