// 두 번 읽은 결과 합치기 (무료 엔진)
// 한국어+영어 모델은 코드·영어를 읽지만 한글을 영어로 착각한다("들어" → "AE").
// 한국어 전용 모델은 한글을 잘 읽지만 영어를 못 읽는다. 그래서 낱말마다 더 확실한 쪽을 고른다.

export interface OcrWord {
  text: string;
  confidence: number; // 0~100
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const hangul = (s: string) => (s.match(/[가-힣]/g) ?? []).length;

/** b가 a와 겹치는 비율 (b 크기 기준) */
function covered(a: OcrWord, b: OcrWord): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w <= 0 || h <= 0 ? 0 : (w * h) / Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
}

/** 혼합 모델의 한 줄에서, 한글을 영어·기호로 착각한 낱말을 같은 자리의 한국어 전용 낱말로 고친다.
 *  진짜 영어 자리에서는 한국어 전용 모델이 숫자·기호를 내놓으므로("server" → "560/610") 바뀌지 않는다. */
function mergeWords(mixed: OcrWord[], korean: OcrWord[]): OcrWord[] {
  const isKoreanLine = mixed.some((m) => hangul(m.text) > 0);
  if (!isKoreanLine) return mixed; // 코드 줄은 그대로
  return mixed.map((m) => {
    if (hangul(m.text) > 0) return m;
    const parts = korean.filter((k) => covered(m, k) > 0.5);
    const sure = parts.filter((k) => k.confidence >= 35 || !parts.some((o) => o !== k && covered(o, k) > 0.5 && o.confidence > k.confidence))
      .sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1);
    const text = sure.map((k) => k.text).join('');
    if (hangul(text) < text.length * 0.6 || text.length === 0) return m;
    // 낱글자로 쪼개져 나오므로 글자 수로 평균 낸 신뢰도로 비교한다
    const confidence = sure.reduce((s, k) => s + k.confidence * k.text.length, 0) / text.length;
    return confidence > m.confidence ? { ...m, text, confidence } : m;
  });
}

/** 줄 글자에서 고칠 낱말만 갈아 끼운다. 낱말 목록을 그냥 이으면 "서 버"처럼 띄어쓰기가 깨지므로 원래 줄 글자를 쓴다 */
export function mergeLine(line: string, mixed: OcrWord[], korean: OcrWord[]): { text: string; confidence: number } {
  const merged = mergeWords(mixed, korean);
  let text = '', from = 0;
  mixed.forEach((m, i) => {
    const at = line.indexOf(m.text, from);
    if (at < 0) return;
    text += line.slice(from, at) + merged[i]!.text;
    from = at + m.text.length;
  });
  const confidence = merged.reduce((s, w) => s + w.confidence, 0) / Math.max(1, merged.length);
  return { text: text + line.slice(from), confidence };
}
