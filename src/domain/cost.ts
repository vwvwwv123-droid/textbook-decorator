// 비용 기록 (F10): 장마다 토큰과 비용을 남겨 출시 가격을 정하는 근거로 쓴다.
// 가격: Anthropic 공식 가격표 (USD / 100만 토큰, 2026-12-21 확인). 바뀌면 여기만 고친다.

export type ModelId = 'claude-haiku-5-5' | 'claude-sonnet-5-5' | 'claude-opus-5-5';

export const MODELS: readonly { id: ModelId; name: string; note: string }[] = [
  { id: 'claude-opus-5-5', name: 'Opus 5.5', note: '가장 정확, 장당 약 100원 (추정)' },
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: '균형, 장당 약 50원 (추정)' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: '가장 쌈, 장당 약 3원 (추정) — 정확도 확인 필요' },
];

interface Price { input: number; output: number; cacheWrite: number; cacheRead: number }
const PRICES: Record<ModelId, Price> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }, // 10만 토큰 이하 요청 기준
};

export interface UsageRecord {
  model: string; // 실제로 답한 모델 (대체 모델로 바뀌었을 수 있음)
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  usd: number;
}

export function priceOf(model: string): Price | null {
  return (PRICES as Record<string, Price>)[model] ?? null;
}

export function usageRecord(model: string, u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): UsageRecord {
  const p = priceOf(model);
  const r = u.cache_read_input_tokens ?? 0;
  const w = u.cache_creation_input_tokens ?? 0;
  const usd = p ? (u.input_tokens * p.input + u.output_tokens * p.output + r * p.cacheRead + w * p.cacheWrite) / 1_000_000 : NaN;
  return { model, inputTokens: u.input_tokens, outputTokens: u.output_tokens, cacheReadTokens: r, cacheWriteTokens: w, usd };
}

export function sumUsd(records: readonly UsageRecord[]): number {
  return records.reduce((s, r) => s + (Number.isFinite(r.usd) ? r.usd : 0), 0);
}

/** "약 52원 ($0.036)" */
export function formatCost(usd: number, krwPerUsd: number): string {
  const krw = usd * krwPerUsd;
  return `약 ${krw < 10 ? krw.toFixed(1) : Math.round(krw).toLocaleString('ko-KR')}원 ($${usd.toFixed(4)})`;
}
