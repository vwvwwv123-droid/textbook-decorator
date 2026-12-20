import { describe, expect, it } from 'vitest';
import { decodeHidden, encodeHidden, stripHidden, visibleText } from './watermark';

describe('워터마크 (F7)', () => {
  it('숨은 기기번호: 넣고 → 복사한 글에서 되찾기', () => {
    const copied = '모듈로 해싱은 데이터 키를' + encodeHidden('k7m2x9p4qa') + ' 해시 값으로 변환한 후';
    expect(decodeHidden(copied)).toBe('k7m2x9p4qa');
  });
  it('숨은 글자는 눈에 안 보이고, 지우면 원문 그대로', () => {
    const text = '본문' + encodeHidden('abc');
    expect(stripHidden(text)).toBe('본문');
  });
  it('숨은 글자가 없으면 null', () => expect(decodeHidden('그냥 글')).toBeNull());
  it('보이는 글: 이름 없으면 "개인 사용"', () => {
    expect(visibleText('', 'k7m2x9p4qa', new Date(2026, 11, 21, 12))).toBe('개인 사용 · k7m2x9 · 2026-12-21 · 공유 금지');
  });
  it('날짜는 기기 시간 기준 (자정 직후에도 그날 날짜)', () => {
    expect(visibleText('나', 'abcdef', new Date(2026, 11, 21, 0, 30))).toContain('2026-12-21');
  });
});
