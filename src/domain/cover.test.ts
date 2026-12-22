import { describe, expect, it } from 'vitest';
import { ART, colorChoices, coverColors, cropArea, defaultCover, packArt, simplify, titleLines, unpackArt, wordLines } from './cover';

/** 크림색 바탕, 빨간 동그라미, 아래쪽 남색 땅 */
function picture(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(ART * ART * 4);
  for (let y = 0; y < ART; y++)
    for (let x = 0; x < ART; x++) {
      const c = (x - 240) ** 2 + (y - 105) ** 2 < 52 ** 2 ? [230, 60, 40] : y > 255 ? [30, 50, 80] : [240, 230, 205];
      d.set([...c, 255], (y * ART + x) * 4);
    }
  return d;
}

describe('표지 만들기', () => {
  it('위쪽 바탕은 0, 또렷한 색은 포인트(3)로 나눈다', () => {
    const { map, bg, pop } = simplify(picture());
    expect(map[20 * ART + 20]).toBe(0);
    expect(map[105 * ART + 240]).toBe(3);
    expect(map[330 * ART + 150]).toBe(2);
    expect(parseInt(bg.slice(1, 3), 16)).toBeGreaterThan(220);
    expect(parseInt(pop.slice(1, 3), 16)).toBeGreaterThan(200);
    expect(parseInt(pop.slice(5, 7), 16)).toBeLessThan(80);
  });
  it('한 가지 색 사진도 오류 없이', () => {
    expect(simplify(new Uint8ClampedArray(ART * ART * 4).fill(128)).map).toHaveLength(ART * ART);
  });
  it('저장했다 꺼내면 그대로', () => {
    const { map } = simplify(picture());
    expect(unpackArt(packArt(map))).toEqual(map);
  });
  it('어두운 바탕엔 흰 글자, 밝은 바탕엔 검은 글자', () => {
    expect(coverColors({ bg: '#2447e6', pop: '#ffdd33' })[2]).toBe('#ffffff');
    expect(coverColors({ bg: '#ffd21f', pop: '#f0432b' })[2]).toBe('#17181c');
  });
  it('사진 네모: 책처럼 세로로 길고, 사진 밖으로 나가지 않고, 아래쪽 정사각형이 그림', () => {
    for (const [w, h] of [[600, 840], [1400, 1050], [700, 1400]] as const)
      for (const [cx, cy, scale] of [[0.5, 0.5, 1], [0, 0, 0.5], [1, 1, 0.3]] as const) {
        const a = cropArea(w, h, cx, cy, scale);
        expect(a.h / a.w).toBeCloseTo(1.4);
        expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(w + 0.01);
        expect(a.y + a.h).toBeLessThanOrEqual(h + 0.01);
        expect(a.art.size).toBe(a.w);
        expect(a.art.y + a.art.size).toBeCloseTo(a.y + a.h);
      }
  });
  it('색 고르기: 사진이 있으면 원본에서 만든 색 네 가지가 앞에 온다', () => {
    expect(colorChoices()).toHaveLength(7);
    const c = colorChoices({ bg: '#204060', pop: '#e06030' });
    expect(c).toHaveLength(11);
    expect(c[1]).toMatchObject({ bg: '#e06030', pop: '#204060' });
  });
  it('큰 제목 줄 나누기: 글자를 빼지 않는다', () => expect(wordLines('처음 만나는 아주아주아주아주긴제목').join('')).toBe('처음만나는아주아주아주아주긴제목'));
  it('기본 표지는 같은 문서면 늘 같다', () => expect(defaultCover('abc')).toEqual(defaultCover('abc')));
  it('제목 줄 나누기: 글자를 빼지 않는다', () => {
    expect(titleLines('처음 만나는 자료구조')).toEqual(['처음 만나는', '자료구조']);
    expect(titleLines('KakaoTalk_20261223_0410').join('')).toBe('KakaoTalk_20261223_0410');
  });
});
