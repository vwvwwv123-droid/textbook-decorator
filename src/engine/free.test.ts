import { describe, expect, it } from 'vitest';
import { cleanOcr } from './free';

describe('cleanOcr', () => {
  it('한글 글자 사이 빈칸을 붙인다', () => expect(cleanOcr('일 관 된 해싱')).toBe('일관된 해싱'));
  it('정상 띄어쓰기는 유지', () => expect(cleanOcr('일관된 해싱은 방식입니다')).toBe('일관된 해싱은 방식입니다'));
  it('한 글자 낱말 하나는 붙이지 않음', () => expect(cleanOcr('도달할 수 없습니다')).toBe('도달할 수 없습니다'));
});
