import { describe, expect, it } from 'vitest';
import { ART, colorChoices, coverColors, cropArea, defaultCover, motifOf, picOf, stylesFor, titleLines, unpackArt, wordLines } from './cover';

describe('표지 만들기', () => {
  it('예전에 만든 표지(색면 지도)도 꺼낼 수 있다', () => {
    const map = unpackArt(btoa(String.fromCharCode(0b11100100).repeat((ART * ART) / 4)));
    expect(map).toHaveLength(ART * ART);
    expect([...map.slice(0, 4)]).toEqual([0, 1, 2, 3]);
  });
  it('어두운 바탕엔 흰 글자, 밝은 바탕엔 검은 글자', () => {
    expect(coverColors({ bg: '#2447e6', pop: '#ffdd33' })[2]).toBe('#ffffff');
    expect(coverColors({ bg: '#ffd21f', pop: '#f0432b' })[2]).toBe('#17181c');
  });
  it('사진 네모: 책처럼 세로로 길고, 사진 밖으로 나가지 않는다', () => {
    for (const [w, h] of [[600, 840], [1400, 1050], [700, 1400]] as const)
      for (const [cx, cy, scale] of [[0.5, 0.5, 1], [0, 0, 0.5], [1, 1, 0.3]] as const) {
        const a = cropArea(w, h, cx, cy, scale);
        expect(a.h / a.w).toBeCloseTo(1.4);
        expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(w + 0.01);
        expect(a.y + a.h).toBeLessThanOrEqual(h + 0.01);
      }
  });
  it('색 고르기: 사진이 있으면 원본에서 만든 색 네 가지가 앞에 온다', () => {
    expect(colorChoices()).toHaveLength(7);
    const c = colorChoices({ bg: '#204060', pop: '#e06030' });
    expect(c).toHaveLength(11);
    expect(c[1]).toMatchObject({ bg: '#e06030', pop: '#204060' });
  });
  it('제목에 맞는 그림을 고르고, 맞는 말이 없으면 그림 없이', () => {
    expect(motifOf('데이터 중심 애플리케이션 설계')).toBe('database');
    expect(motifOf('Consistent Hashing')).toBe('network');
    expect(motifOf('처음 배우는 영어 회화')).toBe('speech');
    expect(motifOf('오늘의 메모')).toBeNull();
    expect(picOf(undefined, '미적분 특강')).toBe('title');
    expect(picOf(undefined, '오늘의 메모')).toBe('none');
  });
  it('전에 만든 표지는 그대로 보인다', () => {
    expect(picOf({ bg: '#000000', pop: '#ffffff', art: 'x' }, '오늘의 메모')).toBe('photo');
    const old = { bg: '#000000', pop: '#ffffff', print: { data: '', colors: [] } };
    expect(stylesFor(old, picOf(old, '')).map((s) => s.id)).toContain('poster');
  });
  it('큰 제목 줄 나누기: 글자를 빼지 않는다', () => expect(wordLines('처음 만나는 아주아주아주아주긴제목').join('')).toBe('처음만나는아주아주아주아주긴제목'));
  it('기본 표지는 같은 문서면 늘 같다', () => expect(defaultCover('abc')).toEqual(defaultCover('abc')));
  it('제목 줄 나누기: 글자를 빼지 않는다', () => {
    expect(titleLines('처음 만나는 자료구조')).toEqual(['처음 만나는', '자료구조']);
    expect(titleLines('KakaoTalk_20261223_0410').join('')).toBe('KakaoTalk_20261223_0410');
  });
});
