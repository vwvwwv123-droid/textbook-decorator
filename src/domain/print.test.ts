import { describe, expect, it } from 'vitest';
import { mainColors, packPrint, PRINT_H, PRINT_W, redraw, tint, unpackPrint } from './print';

const N = PRINT_W * PRINT_H;
const at = (x: number, y: number) => y * PRINT_W + x;
/** 크림색 바탕, 빨간 동그라미, 남색 땅, 가는 검은 글자 획. 사진처럼 잡티를 섞는다 */
function photo(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(N * 4);
  let seed = 7;
  for (let y = 0; y < PRINT_H; y++)
    for (let x = 0; x < PRINT_W; x++) {
      const c = y > 60 && y < 110 && x > 60 && x < 300 && x % 24 < 5 ? [25, 25, 30] : (x - 280) ** 2 + (y - 260) ** 2 < 70 ** 2 ? [230, 60, 40] : y > 420 ? [30, 50, 90] : [240, 230, 205];
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const noise = (seed / 2147483648 - 0.5) * 24;
      d.set([c[0]! + noise, c[1]! + noise, c[2]! + noise, 255], at(x, y) * 4);
    }
  return d;
}

describe('표지 사진 다시 그리기', () => {
  const made = redraw(photo()), color = (x: number, y: number) => made.colors[made.tone[at(x, y)]!]!;
  const near = (hex: string, rgb: number[]) => [1, 3, 5].forEach((i, k) => expect(Math.abs(parseInt(hex.slice(i, i + 2), 16) - rgb[k]!)).toBeLessThan(45));

  it('바탕·동그라미·땅이 원래 색에 가깝게 나뉜다', () => {
    near(color(40, 300), [240, 230, 205]);
    near(color(280, 260), [230, 60, 40]);
    near(color(200, 500), [30, 50, 90]);
  });
  it('가는 글자 획이 뭉개지지 않는다', () => {
    let kept = 0;
    for (let x = 74; x < 290; x += 24) if (made.line[at(x, 85)] || made.tone[at(x, 85)]! < made.tone[at(x + 11, 85)]!) kept++;
    expect(kept).toBe(9);
  });
  it('잡티는 사라진다: 넓은 바탕이 한 가지 색', () => {
    const seen = new Set<number>();
    for (let y = 200; y < 400; y += 3) for (let x = 20; x < 180; x += 3) seen.add(made.tone[at(x, y)]!);
    expect(seen.size).toBe(1);
  });
  it('바탕색은 가장 넓은 색, 포인트색은 또렷한 색', () => {
    const { bg, pop } = mainColors(made.tone, made.colors);
    near(bg, [240, 230, 205]);
    expect(pop).not.toBe(bg);
    expect(made.colors).toContain(pop);
  });
  it('색을 바꿔도 어두운 곳은 어둡고 밝은 곳은 밝다', () => {
    const y = tint(made.colors, { bg: '#2447e6', pop: '#ffdd33' }).map((c) => parseInt(c.slice(1, 3), 16) + 2 * parseInt(c.slice(3, 5), 16));
    expect(y[y.length - 1]).toBeGreaterThan(y[0]! + 300);
  });
  it('저장했다 꺼내면 그대로', () => {
    const back = unpackPrint(packPrint(made));
    expect(back.tone).toEqual(made.tone);
    expect(back.line).toEqual(made.line);
  });
  it('한 가지 색 사진도 오류 없이', () => {
    const plain = redraw(new Uint8ClampedArray(N * 4).fill(128));
    expect(plain.colors.length).toBeGreaterThan(0);
    expect(mainColors(plain.tone, plain.colors).pop).toMatch(/^#[0-9a-f]{6}$/);
  });
});
