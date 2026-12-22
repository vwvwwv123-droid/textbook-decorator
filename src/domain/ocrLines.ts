// OCR 줄 → 문단 (무료 엔진)
// Tesseract가 휘어진 사진에서 문단을 하나로 뭉치는 경우가 많아, 줄 위치로 다시 나눈다.
// 신뢰도가 낮은 줄(옆 페이지 글자, 그림 테두리 등 잡음)은 버린다.

export interface OcrLine {
  text: string;
  top: number;
  bottom: number;
  confidence: number; // 0~100
  left?: number;
  right?: number;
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

/** 본문 기둥을 기준으로 줄을 정리한다.
 *  - 본문 기둥 바깥에 있고 신뢰도도 낮은 줄(옆 쪽·뒤에 깔린 책의 잘린 글자)은 버린다. 또렷한 줄은 책의 옆 메모일 수 있어 남긴다.
 *  - 본문이 한 단이면 위에서 아래로 다시 늘어놓는다. 두 단이면 OCR이 정한 순서를 그대로 둔다. */
export function arrangeLines(lines: OcrLine[]): OcrLine[] {
  const span = (l: OcrLine) => (l.right ?? 0) - (l.left ?? 0);
  const good = lines.filter((l) => l.confidence >= MIN_CONFIDENCE);
  const widest = Math.max(0, ...good.map(span));
  if (widest === 0) return lines;
  const body = good.filter((l) => span(l) >= widest * 0.6);
  const left = Math.min(...body.map((l) => l.left!)), right = Math.max(...body.map((l) => l.right!));
  const kept = lines.filter((l) => {
    const center = (l.left! + l.right!) / 2;
    return (center >= left && center <= right) || l.confidence >= SIDE_CONFIDENCE;
  });
  const oneColumn = right - left < widest * 1.5;
  return oneColumn ? [...kept].sort((a, b) => a.top + a.bottom - b.top - b.bottom) : kept;
}

/** 본문 기둥 바깥 줄은 이만큼 또렷해야 남긴다 */
const SIDE_CONFIDENCE = 80;

/** 다른 방식으로 읽은 줄 가운데, 이미 읽은 줄과 겹치지 않는 또렷한 한글 줄 = 빠뜨린 줄(주로 큰 제목) */
export function missedLines(lines: OcrLine[], others: OcrLine[]): OcrLine[] {
  const overlaps = (a: OcrLine, b: OcrLine) => {
    const w = Math.min(a.right!, b.right!) - Math.max(a.left!, b.left!), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > Math.min(a.bottom - a.top, b.bottom - b.top) * 0.3;
  };
  const read = lines.filter((l) => l.confidence >= MIN_CONFIDENCE);
  return others.filter((o) => o.confidence >= 75 && (o.text.match(/[가-힣]/g) ?? []).length >= 2 && !read.some((l) => overlaps(l, o)));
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
