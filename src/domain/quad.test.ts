import { describe, expect, it } from 'vitest';
import { findBook, flattenQuad, type Quad } from './quad';

const W = 300, H = 400;
/** 나뭇결이 있는 책상 위의 기울어진 책. 책 안에는 굵은 가로줄이 있다 */
function desk(quad: Quad) {
  const data = new Uint8ClampedArray(W * H * 4);
  const inside = (x: number, y: number) => quad.every((p, i) => { const q = quad[(i + 1) % 4]!; return (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) >= 0; });
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const grain = y % 5 < 1 ? 28 : 0;
      const c = inside(x, y) ? (y > 100 && y < 125 ? [30, 60, 120] : [240, 232, 210]) : [130 - grain, 100 - grain, 75 - grain];
      data.set([...c, 255], (y * W + x) * 4);
    }
  return { data, width: W, height: H };
}

describe('책 찾아 펴기', () => {
  const book: Quad = [{ x: 52, y: 50 }, { x: 250, y: 60 }, { x: 244, y: 345 }, { x: 60, y: 338 }];
  it('네모가 어긋나도 책의 네 모서리를 찾는다 (나뭇결·표지 안의 줄에 속지 않음)', () => {
    const { quad, found } = findBook(desk(book), { x: 68, y: 72, w: 170, h: 250 });
    expect(found).toBe(4);
    quad.forEach((p, i) => expect(Math.hypot(p.x - book[i]!.x, p.y - book[i]!.y)).toBeLessThan(7));
  });
  it('펴고 나면 책상이 남지 않는다', () => {
    const img = desk(book), flat = flattenQuad(img, findBook(img, { x: 68, y: 72, w: 170, h: 250 }).quad, 50, 70, 0.03);
    for (const [x, y] of [[0, 0], [49, 0], [49, 69], [0, 69]] as const) expect(flat[(y * 50 + x) * 4]).toBeGreaterThan(200);
  });
  it('테두리가 안 보이면 네모를 그대로 쓴다', () => {
    const { quad, found } = findBook({ data: new Uint8ClampedArray(W * H * 4).fill(200), width: W, height: H }, { x: 50, y: 40, w: 200, h: 280 });
    expect(found).toBe(0);
    expect(quad[2]).toEqual({ x: 250, y: 320 });
  });
});
