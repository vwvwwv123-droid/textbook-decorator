import { describe, expect, it } from 'vitest';
import { allPens, paintRange, rebase, segments, storePens } from './pens';
import type { Pen } from './types';

const T = '스레드는 메모리를 함께 쓴다.';
const hl = (from: number, to: number, color: Pen['color'] = 'yellow'): Pen => ({ from, to, kind: 'hl', color });

describe('낱말 표시', () => {
  it('이어서 칠하면 하나로 잇고, 다른 색은 겹친 곳만 바꾼다', () => {
    const one = paintRange(T, [], { from: 0, to: 4 }, { kind: 'hl', color: 'yellow' });
    const two = paintRange(T, one, { from: 5, to: 9 }, { kind: 'hl', color: 'yellow' });
    expect(two).toEqual([hl(0, 9)]);
    expect(paintRange(T, two, { from: 5, to: 9 }, { kind: 'hl', color: 'pink' })).toEqual([hl(0, 4), hl(5, 9, 'pink')]);
  });
  it('밑줄은 형광펜 위에 겹치고, 지우개는 문지른 곳만 모두 지운다', () => {
    const both = paintRange(T, [hl(0, 9)], { from: 5, to: 9 }, { kind: 'ul', color: 'blue' });
    expect(both).toHaveLength(2);
    expect(paintRange(T, both, { from: 5, to: 9 }, null)).toEqual([hl(0, 4)]);
  });
  it('별표는 첫 낱말에 하나', () => {
    expect(paintRange(T, [], { from: 5, to: 16 }, { kind: 'star', color: 'pink' })).toEqual([{ from: 5, to: 9, kind: 'star', color: 'pink' }]);
  });
  it('문장 전체를 칠하면 예전처럼 색 하나로 저장한다', () => {
    const all = paintRange(T, [], { from: 0, to: T.length }, { kind: 'hl', color: 'blue' });
    expect(storePens(T, all)).toEqual({ color: 'blue', pens: [] });
    expect(storePens(T, paintRange(T, allPens(T, 'blue'), { from: 0, to: 4 }, null))).toEqual({ color: null, pens: [hl(5, T.length, 'blue')] });
  });
  it('조각을 이어 붙이면 원래 글자', () => {
    const cut = segments(T, [hl(0, 9), { from: 5, to: 12, kind: 'ul', color: 'pink' }]);
    expect(cut.map((s) => s.text).join('')).toBe(T);
    expect(cut.map((s) => s.pens.length)).toEqual([1, 2, 1, 0]);
  });
  it('글자를 고치면 뒤의 표시가 따라간다', () => {
    expect(rebase([hl(5, 9)], T, '커널 ' + T)).toEqual([hl(8, 12)]);
    expect(rebase([hl(5, 9)], T, '스레드는 함께 쓴다.')).toEqual([]);
  });
});
