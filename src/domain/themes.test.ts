import { describe, expect, it } from 'vitest';
import { getTheme, splitHeadingNumber, THEMES } from './themes';

describe('테마 (F5)', () => {
  it('테마마다 변수가 모두 있고 id가 겹치지 않음', () => {
    const keys = Object.keys(THEMES[0]!.vars);
    for (const t of THEMES) expect(Object.keys(t.vars)).toEqual(keys);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });
  it('모르는 테마와 없앤 테마는 기본 테마', () => expect([getTheme('없음').id, getTheme('night').id]).toEqual(['mono', 'mono']));
  it('제목 번호 나누기', () => {
    expect(splitHeadingNumber('3.5 일관된 해싱')).toEqual({ num: '3.5', title: '일관된 해싱' });
    expect(splitHeadingNumber('1. 시작하기')).toEqual({ num: '1.', title: '시작하기' }); // 점을 빼면 원문과 달라진다
    expect(splitHeadingNumber('일관된 해싱')).toEqual({ num: null, title: '일관된 해싱' });
  });
});
