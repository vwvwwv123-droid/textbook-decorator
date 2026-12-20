import { describe, expect, it } from 'vitest';
import { formatCost, sumUsd, usageRecord } from './cost';

describe('비용 기록 (F10)', () => {
  it('Sonnet 5.5: 입력 6,300 + 출력 2,200 토큰 = $0.0346', () => {
    const r = usageRecord('claude-sonnet-5-5', { input_tokens: 6300, output_tokens: 2200 });
    expect(r.usd).toBeCloseTo(0.0346, 6);
  });
  it('캐시 읽기·쓰기도 센다', () => {
    const r = usageRecord('claude-opus-5-5', { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000 });
    expect(r.usd).toBeCloseTo(5.2, 6);
  });
  it('모르는 모델은 NaN, 합계에서는 뺀다', () => {
    const r = usageRecord('unknown', { input_tokens: 1, output_tokens: 1 });
    expect(r.usd).toBeNaN();
    expect(sumUsd([r, usageRecord('claude-haiku-5-5', { input_tokens: 1_000_000, output_tokens: 0 })])).toBeCloseTo(0.1, 6);
  });
  it('원화 표시', () => {
    expect(formatCost(0.0346, 1450)).toBe('약 50원 ($0.0346)');
    expect(formatCost(0.0017, 1450)).toBe('약 2.5원 ($0.0017)');
  });
});
