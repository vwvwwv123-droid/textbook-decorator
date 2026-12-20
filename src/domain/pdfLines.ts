// PDF 글자 조각 → 문단 (F2)
// PDF에는 "문단"이 없다. 글자 조각의 세로 위치(y)와 크기(h)만 있다.
// 줄 간격이 평소보다 크게 벌어지거나 글자 크기가 바뀌면 새 문단으로 본다.

export interface PdfItem {
  str: string;
  y: number; // 쪽 아래에서부터의 높이
  h: number; // 글자 크기
  eol: boolean; // 이 조각 뒤에서 줄이 바뀜
}

interface Line { text: string; y: number; h: number }

export function toLines(items: PdfItem[]): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  for (const it of items) {
    if (it.str) {
      cur ??= { text: '', y: it.y, h: it.h };
      cur.text += it.str;
      cur.h = Math.max(cur.h, it.h);
    }
    if (it.eol && cur) {
      if (cur.text.trim()) lines.push(cur);
      cur = null;
    }
  }
  if (cur?.text.trim()) lines.push(cur);
  return lines;
}

/** 아래쪽 25% 값. 문단이 짧고 많으면 중앙값이 "문단 사이 간격"이 되어 버려서 아래쪽 값을 "보통 줄 간격"으로 쓴다 */
function lowerQuartile(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 4)]! : 0;
}

/** 문단 목록 (문단 안 줄은 \n) */
export function toParagraphs(items: PdfItem[]): string[] {
  const lines = toLines(items);
  if (lines.length === 0) return [];
  const gaps = lines.slice(1).map((l, i) => Math.abs(lines[i]!.y - l.y)).filter((g) => g > 0);
  const normal = lowerQuartile(gaps) || lines[0]!.h * 1.4;
  const paras: string[][] = [[lines[0]!.text]];
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1]!, line = lines[i]!;
    const gap = Math.abs(prev.y - line.y);
    const sizeChanged = Math.abs(prev.h - line.h) / Math.max(prev.h, line.h) > 0.15;
    if (gap > normal * 1.4 || sizeChanged) paras.push([line.text]);
    else paras[paras.length - 1]!.push(line.text);
  }
  return paras.map((p) => p.join('\n'));
}
