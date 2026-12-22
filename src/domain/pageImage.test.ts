import { describe, expect, it } from 'vitest';
import { enhance, linesAreVertical, quarterTurn, splitSpread, straighten, type Gray } from './pageImage';

/** 가짜 책 쪽: 흰 바탕에 글자 대신 작은 검은 네모를 줄지어 그린다. dy = 줄이 휘는 모양 */
function page(w: number, h: number, dy: (x: number) => number = () => 0, skip: (x: number) => boolean = () => false): Gray {
  const data = new Uint8Array(w * h).fill(255);
  for (let line = 60; line < h - 60; line += 30)
    for (let x = 40; x < w - 40; x++) {
      if ((x + ((line * line) / 900) * 5) % 14 > 9 || skip(x)) continue; // 줄마다 글자 위치를 어긋나게
      const top = Math.round(line + dy(x));
      for (let y = top; y < top + 12; y++) if (y >= 0 && y < h) data[y * w + x] = 0;
    }
  return { w, h, data };
}

/** 가운데 부분에서 글자가 하나도 없는 가로줄의 비율. 글줄이 반듯할수록 크다 */
function clearRows(g: Gray): number {
  let clear = 0, n = 0;
  for (let y = Math.floor(g.h * 0.3); y < g.h * 0.7; y++, n++) {
    let ink = 0;
    for (let x = Math.floor(g.w * 0.12); x < g.w * 0.88; x++) if (g.data[y * g.w + x]! < 100) ink++;
    if (ink < g.w * 0.01) clear++;
  }
  return clear / n;
}

describe('enhance', () => {
  it('그늘진 종이도 흰색, 글자는 검정, 어두운 책상은 지운다', () => {
    const g = page(600, 800);
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        const i = y * g.w + x, light = 230 - (x / g.w) * 80;
        g.data[i] = y > 740 ? 20 : g.data[i] === 0 ? light * 0.25 : light;
      }
    const out = enhance(g);
    const at = (x: number, y: number) => out.data[y * out.w + x]!;
    expect(at(20, 300)).toBeGreaterThan(240);
    expect(at(580, 300)).toBeGreaterThan(240);
    let darkest = 255;
    for (let y = 300; y < 330; y++) for (let x = 40; x < 60; x++) darkest = Math.min(darkest, at(x, y));
    expect(darkest).toBeLessThan(60); // 글자
    expect(at(300, 780)).toBeGreaterThan(240); // 책상
  });
});

describe('방향과 쪽 나누기', () => {
  it('네 번 돌리면 제자리', () => {
    const g = page(120, 200);
    expect(quarterTurn(quarterTurn(quarterTurn(quarterTurn(g, 1), 1), 1), 1).data).toEqual(g.data);
    expect(quarterTurn(quarterTurn(g, 1), 3).data).toEqual(g.data);
  });
  it('옆으로 누운 사진을 알아챈다', () => {
    const g = page(700, 900);
    expect(linesAreVertical(g)).toBe(false);
    expect(linesAreVertical(quarterTurn(g, 1))).toBe(true);
  });
  it('펼친 책은 두 쪽으로, 한 쪽은 그대로', () => {
    expect(splitSpread(page(700, 900))).toHaveLength(1);
    expect(splitSpread(page(1300, 900))).toHaveLength(1); // 가로로 넓지만 가운데가 비지 않음
    const two = splitSpread(page(1300, 900, () => 0, (x) => x > 610 && x < 690));
    expect(two).toHaveLength(2);
    expect(two[0]!.w).toBeGreaterThan(600);
    expect(two[0]!.w).toBeLessThan(700);
  });
});

describe('straighten', () => {
  it('기울어진 글줄을 편다', () => {
    const g = page(900, 1100, (x) => (x - 450) * 0.08);
    expect(clearRows(g)).toBeLessThan(0.1);
    expect(clearRows(straighten(g, 1100))).toBeGreaterThan(0.3);
  });
  it('휘어진 글줄을 편다', () => {
    const g = page(900, 1100, (x) => ((x - 450) / 450) ** 2 * 45);
    expect(clearRows(g)).toBeLessThan(0.1);
    expect(clearRows(straighten(g, 1100))).toBeGreaterThan(0.3);
  });
});
