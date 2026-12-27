import { describe, expect, it } from 'vitest';
import { fitOnePage, PAPER, paperLook, squeeze, type PaperLook } from './paper';

/** 글자 수로 어림한 장 수 */
const pagesOf = (letters: number) => (l: PaperLook) => {
  const pt = 0.3528, perLine = (210 - 2 * l.side) / (l.size * pt * (1 + l.gap / 100)), lines = (297 - 2 * l.top) / (l.size * pt * l.line);
  return Math.ceil(letters / (perLine * lines));
};

describe('인쇄 종이 설정 (F6)', () => {
  it('저장된 값이 없거나 이상하면 쓸 수 있는 값으로', () => {
    expect(paperLook(undefined)).toEqual(PAPER);
    expect(paperLook({ side: 999, top: NaN, size: '큼' as unknown as number, gap: -3 })).toEqual({ ...PAPER, side: 40, gap: -3 });
  });
  it('촘촘하게: 0이면 그대로, 이미 더 촘촘한 값은 넓히지 않는다', () => {
    expect(squeeze(PAPER, 0)).toEqual(PAPER);
    expect(squeeze({ ...PAPER, side: 6 }, 1)).toEqual({ side: 6, top: 10, size: 8, gap: -4, line: 1.4 });
  });
  it('한 장에 맞추기: 들어가는 것 중 가장 덜 줄인다', () => {
    const count = pagesOf(1500), one = fitOnePage(PAPER, count)!;
    expect(count(PAPER)).toBe(2);
    expect(count(one)).toBe(1);
    expect(one.size).toBeGreaterThan(9);
  });
  it('너무 길면 억지로 줄이지 않는다', () => expect(fitOnePage(PAPER, pagesOf(20000))).toBeNull());
});
