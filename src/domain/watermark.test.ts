import { describe, expect, it } from 'vitest';
import { visibleText } from './watermark';

describe('워터마크 (F7)', () => {
  it('보이는 글: 이름 없으면 "개인 사용"', () => {
    expect(visibleText('', 'k7m2x9p4qa', new Date(2026, 11, 21, 12))).toBe('개인 사용 · k7m2x9 · 2026-12-21 · 공유 금지');
  });
  it('날짜는 기기 시간 기준 (자정 직후에도 그날 날짜)', () => {
    expect(visibleText('나', 'abcdef', new Date(2026, 11, 21, 0, 30))).toContain('2026-12-21');
  });
});
