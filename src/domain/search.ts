// 책 안에서 찾기. 띄어쓰기와 대소문자는 달라도 찾는다 (읽은 글자는 띄어쓰기가 자주 틀린다)
import { pieces } from './edit';
import type { DocBlock } from './types';

/** text[from..to)가 찾은 글자 */
export interface Found { at: string; text: string; from: number; to: number }

export function search(blocks: DocBlock[], query: string, limit = 100): Found[] {
  const want = squeeze(query).text, out: Found[] = [];
  if (!want) return out;
  for (const b of blocks) {
    for (const [i, piece] of pieces(b).entries()) {
      const text = piece.trim(), { text: small, index } = squeeze(text), k = small.indexOf(want);
      if (k < 0) continue;
      out.push({ at: `${b.id}:${i}`, text, from: index[k]!, to: index[k + want.length - 1]! + 1 });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/** 빈칸을 빼고 소문자로. index는 원래 글자의 자리 */
function squeeze(s: string): { text: string; index: number[] } {
  let text = '';
  const index: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (/\s/.test(s[i]!)) continue;
    const low = s[i]!.toLowerCase();
    text += low.length === 1 ? low : s[i]!;
    index.push(i);
  }
  return { text, index };
}
