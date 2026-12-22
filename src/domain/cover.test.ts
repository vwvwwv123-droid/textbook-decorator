import { describe, expect, it } from 'vitest';
import { ART, coverColors, defaultCover, packArt, simplify, titleLines, unpackArt } from './cover';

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
  it('기본 표지는 같은 문서면 늘 같다', () => expect(defaultCover('abc')).toEqual(defaultCover('abc')));
  it('제목 줄 나누기: 글자를 빼지 않는다', () => {
    expect(titleLines('처음 만나는 자료구조')).toEqual(['처음 만나는', '자료구조']);
    expect(titleLines('KakaoTalk_20261223_0410').join('')).toBe('KakaoTalk_20261223_0410');
  });
});
