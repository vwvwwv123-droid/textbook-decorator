// OCR 줄 → 문단 (무료 엔진)
// Tesseract가 휘어진 사진에서 문단을 하나로 뭉치는 경우가 많아, 줄 위치로 다시 나눈다.
// 신뢰도가 낮은 줄(옆 페이지 글자, 그림 테두리 등 잡음)은 버린다.

export interface OcrLine {
  text: string;
  top: number;
  bottom: number;
  confidence: number; // 0~100
}

export const MIN_CONFIDENCE = 55;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
}

/** 줄 앞뒤의 세로줄·점 잡음 ("| 본문 |") 지우기 */
export function trimNoise(text: string): string {
  return text.replace(/^[\s|¦!.,'"`~_—-]+/, '').replace(/[\s|¦_—-]+$/, '');
}

export function ocrParagraphs(lines: OcrLine[]): string[] {
  const kept = lines
    .filter((l) => l.confidence >= MIN_CONFIDENCE)
    .map((l) => ({ ...l, text: trimNoise(l.text) }))
    .filter((l) => l.text.length >= 2);
  if (kept.length === 0) return [];
  const height = median(kept.map((l) => l.bottom - l.top)) || 1;
  const paras: string[][] = [[kept[0]!.text]];
  for (let i = 1; i < kept.length; i++) {
    const gap = kept[i]!.top - kept[i - 1]!.bottom;
    if (gap > height * 0.9) paras.push([kept[i]!.text]);
    else paras[paras.length - 1]!.push(kept[i]!.text);
  }
  return paras.map((p) => p.join('\n'));
}
