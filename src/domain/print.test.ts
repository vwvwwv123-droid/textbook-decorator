import { expect, it } from 'vitest';
import { paperAndInk, PRINT_H, PRINT_W, tint, unpackPrint } from './print';

it('전에 저장한 표지를 꺼낼 수 있다', () => {
  const p = unpackPrint({ data: btoa(String.fromCharCode(0b1010_0011).repeat((PRINT_W * PRINT_H) / 2)), colors: [] });
  expect([p.tone[0], p.line[0], p.tone[1], p.line[1]]).toEqual([3, 0, 2, 1]);
  expect(p.tone).toHaveLength(PRINT_W * PRINT_H);
});
it('다른 색으로 칠해도 밝기 순서를 지킨다', () => {
  const y = (h: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(h.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k]!, 0);
  const made = tint(['#101010', '#606060', '#a0a0a0', '#f0f0f0'], { bg: '#2447e6', pop: '#ffdd33' }).map(y);
  expect(made).toEqual([...made].sort((a, b) => a - b));
});
it('종이는 밝고 잉크는 어둡다', () => expect(paperAndInk({ bg: '#2447e6', pop: '#ffdd33' }).paper > '#c0').toBe(true));
