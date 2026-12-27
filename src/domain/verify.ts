// 원문 대조 (F8, N3): "내용은 바꾸지 않는다"를 기계로 확인한다.
// 원문 = 엔진이 읽은 글자 그대로(칸으로 나누기 전). 화면 = 꾸민 뒤 실제로 보이는 글자.
// 띄어쓰기·줄바꿈·눈에 안 보이는 글자는 모양이라 비교에서 뺀다. 글자가 하나라도 다르면 알려 준다.

/** 눈에 안 보이는 글자(폭 0 문자) 지우기. 전자책·PDF 글에 섞여 있을 때가 있다 */
const stripHidden = (text: string) => text.replace(/[\u{200b}\u{200c}\u{2060}]/gu, '');

export interface Change {
  kind: 'missing' | 'added' | 'changed';
  original?: string; // 원문 문장
  shown?: string; // 화면 문장
}

export type VerifyResult = { ok: true; sentences: number } | { ok: false; sentences: number; changes: Change[] };

/** 비교용: 숨은 글자와 모든 빈칸 지우기 */
export function normalize(s: string): string {
  return stripHidden(s).replace(/\s+/g, '');
}

/** 문장 단위로 자르기 (마침표·물음표·느낌표 뒤, 또는 줄바꿈) */
export function sentences(text: string): string[] {
  return stripHidden(text)
    .split(/(?<=[.?!。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => normalize(s).length > 0);
}

export function verify(original: string, shown: string): VerifyResult {
  let a = sentences(original);
  let b = sentences(shown);
  const total = a.length;
  if (normalize(original) === normalize(shown)) return { ok: true, sentences: total };

  // 앞뒤로 똑같은 부분은 빼고 다른 가운데만 비교한다 (책 한 권도 버티게)
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && normalize(a[head]!) === normalize(b[head]!)) head++;
  while (tail < a.length - head && tail < b.length - head && normalize(a[a.length - 1 - tail]!) === normalize(b[b.length - 1 - tail]!)) tail++;
  a = a.slice(head, a.length - tail);
  b = b.slice(head, b.length - tail);
  if (a.length * b.length > 20_000_000) return { ok: false, sentences: total, changes: [{ kind: 'changed', original: a[0], shown: b[0] }] };

  // 문장 목록끼리 가장 긴 공통 부분(LCS)을 찾아, 빠진 문장·더해진 문장을 고른다
  const na = a.map(normalize), nb = b.map(normalize);
  const n = a.length, m = b.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i]![j] = na[i] === nb[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);

  const raw: Change[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && na[i] === nb[j]) { i++; j++; }
    else if (j >= m || (i < n && dp[i + 1]![j]! >= dp[i]![j + 1]!)) raw.push({ kind: 'missing', original: a[i++] });
    else raw.push({ kind: 'added', shown: b[j++] });
  }
  // 바로 붙어 있는 "빠짐 + 더해짐"은 "바뀜" 하나로 묶는다
  const changes: Change[] = [];
  for (let k = 0; k < raw.length; k++) {
    const c = raw[k]!, next = raw[k + 1];
    if (c.kind === 'missing' && next?.kind === 'added') { changes.push({ kind: 'changed', original: c.original, shown: next.shown }); k++; }
    else changes.push(c);
  }
  return { ok: false, sentences: total, changes };
}
