import { describe, expect, it } from 'vitest';
import { coverArt, PHOTO_H, PHOTO_W } from './art';
import { ART, unpackArt } from './cover';

function photo(color: (x: number, y: number) => number[]) {
  const px = new Uint8ClampedArray(PHOTO_W * PHOTO_H * 4);
  for (let y = 0; y < PHOTO_H; y++) for (let x = 0; x < PHOTO_W; x++) px.set([...color(x, y), 255], (y * PHOTO_W + x) * 4);
  return px;
}
const count = (map: Uint8Array) => [0, 1, 2, 3].map((r) => map.filter((v) => v === r).length / map.length);

describe('사진 → 단순한 그림', () => {
  it('그늘진 공도 한 색으로 합쳐 가운데에 놓는다', () => {
    const made = coverArt(photo((x, y) => {
      const k = 0.78 + 0.22 * (x / PHOTO_W), ball = Math.hypot(x - 130, y - 400) < 90;
      return (ball ? [225 - (y - 310) * 0.2, 90, 50] : [245, 232, 208]).map((v) => v * k);
    }));
    expect(made.clear).toBe(true);
    const map = unpackArt(made.art!), part = count(map);
    expect(part[3]).toBeGreaterThan(0.3); // 포인트색 하나로
    expect(part[1]! + part[2]!).toBeLessThan(0.05);
    expect(map[(ART / 2) * ART + ART / 2]).toBe(3);
    expect([map[0], map[ART - 1], map[ART * ART - 1]]).toEqual([0, 0, 0]);
  });
  it('덜 잘린 책상이 ㄴ자로 남아도 그림에 넣지 않는다', () => {
    const made = coverArt(photo((x, y) => (Math.hypot(x - 210, y - 330) < 90 ? [240, 50, 60] : y > 560 || (x < 8 && y > 380) ? [225, 220, 212] : [28, 54, 94])));
    const map = unpackArt(made.art!);
    expect(map.slice(ART * (ART - 20)).every((v) => v === 0)).toBe(true);
  });
  it('글씨뿐인 표지는 그림을 만들지 않는다', () => {
    const made = coverArt(photo((x, y) => (y > 200 && y < 240 && x > 60 && x < 340 && x % 34 < 20 ? [30, 30, 30] : [250, 250, 250])));
    expect(made.art).toBeUndefined();
    expect(made.clear).toBe(false);
  });
  it('자잘한 무늬가 가득하면 알아볼 수 없다고 알려 준다', () => {
    let s = 7;
    const cells = Array.from({ length: 600 }, () => { const n = () => (s = (s * 16807) % 2147483647) % 256; return [n(), n(), n()]; });
    expect(coverArt(photo((x, y) => cells[Math.floor(y / 28) * 20 + Math.floor(x / 28)]!)).clear).toBe(false);
  });
});
