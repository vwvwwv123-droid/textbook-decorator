// PDF 여러 쪽을 함께 보고 다듬기: 쪽마다 반복되는 머리글·쪽 번호 빼기, 다음 쪽으로 이어지는 문장 잇기.
// 무엇을 뺐는지는 책에 남겨 「원문 확인」에서 보여 준다 (N3: 말없이 빼지 않는다).
import type { Reading } from './book';
import { toLines, toParagraphs, type Line, type PdfItem } from './pdfLines';
import { toBlocks } from './structure';

export interface PdfPage { items: PdfItem[]; bottom: number; top: number }
export interface TrimmedPage { lines: Line[]; trimmed: string[] }

/** 머리글·꼬리말이 있을 만한 위아래 끝 */
const EDGE = 0.12;
/** 쪽 번호만 있는 줄: "12", "- 12 -", "p. 12", "12 / 300" */
const PAGE_NUMBER = /^[\s\-–—|·]*(?:p\.?|page)?\s*(\d{1,4})(?:\s*\/\s*\d{1,4})?[\s\-–—|·]*$/i;

/** 가장 많은 글자가 쓰는 크기 = 본문 크기 */
export function bodySize(pages: { lines: Line[] }[]): number {
  const count = new Map<number, number>();
  for (const { lines } of pages) for (const l of lines) { const h = Math.round(l.h * 2) / 2; count.set(h, (count.get(h) ?? 0) + l.text.length); }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** 여러 쪽의 같은 높이에 반복되는 줄을 뺀다. 숫자가 바뀌는 줄은 쪽을 따라 하나씩 커질 때만 쪽 번호로 본다 */
export function trimPages(pages: PdfPage[]): TrimmedPage[] {
  const all = pages.map((p) => ({ lines: toLines(p.items) }));
  const body = bodySize(all);
  const signs = (l: Line, page: number): string[] => {
    const { top, bottom } = pages[page]!, edge = (top - bottom) * EDGE;
    if ((l.y < top - edge && l.y > bottom + edge) || l.h > body * 1.05) return [];
    const text = l.text.replace(/\s+/g, ' ').trim(), y = Math.round(l.y);
    const only = PAGE_NUMBER.exec(text);
    if (only) return [`#${Number(only[1]) - page}@${y}`];
    const out = [`=${text}@${y}`];
    // "문제 1", "문제 2"처럼 쪽마다 하나씩인 진짜 제목을 지키려고, 번호가 붙은 줄은 본문보다 작을 때만 머리글로 본다
    if (l.h < body * 0.97) {
      const tail = /^(.*\D)(\d{1,4})$/.exec(text), head = /^(\d{1,4})(\D.*)$/.exec(text);
      if (tail) out.push(`${tail[1]!.trim()}#${Number(tail[2]) - page}@${y}`);
      if (head) out.push(`#${Number(head[1]) - page}${head[2]!.trim()}@${y}`);
    }
    return out;
  };
  const seen = new Map<string, Set<number>>();
  all.forEach(({ lines }, i) => { for (const l of lines) for (const s of signs(l, i)) seen.set(s, (seen.get(s) ?? new Set()).add(i)); });
  return all.map(({ lines }, i) => {
    const repeated = (l: Line) => signs(l, i).some((s) => seen.get(s)!.size >= 3);
    return { lines: lines.filter((l) => !repeated(l)), trimmed: lines.filter(repeated).map((l) => l.text.trim()) };
  });
}

/** 글자가 있는 쪽들을 칸으로. null은 스캔한 쪽이라 따로 읽는다 */
export function readTextPages(pages: (TrimmedPage | null)[]): (Reading | null)[] {
  const body = bodySize(pages.filter((p) => p !== null));
  const made = pages.map((p) => p && { paras: toParagraphs(p.lines), trimmed: p.trimmed, right: Math.max(0, ...p.lines.map((l) => l.right)), left: Math.min(...p.lines.map((l) => l.left)) });
  // 원문은 쪽을 잇기 전의 글자 그대로
  const originals = made.map((p) => p?.paras.map((x) => x.text).join('\n') ?? '');
  const isText = (p: { text: string; size: number }) => toBlocks([p], body)[0]?.kind === 'paragraph';
  let tail: { text: string; size: number; right: number } | undefined, edge = 0;
  for (const p of made) {
    const first = p?.paras[0];
    if (!p || !first) { tail = undefined; continue; }
    // 문장이 안 끝났고, 줄을 끝까지 채웠고, 다음 쪽이 들여쓰기 없이 같은 크기로 시작하면 이어진 문장이다
    const goesOn = tail && !/[.?!。…:;][\s"'”’)\]]*$/.test(tail.text) && tail.right >= edge
      && Math.abs(tail.size - first.size) < 0.5 && first.left - p.left < first.size * 0.5 && isText(tail) && isText(first);
    if (goesOn) {
      tail!.text += '\n' + first.text;
      tail!.right = first.right;
      p.paras.shift();
    }
    tail = p.paras.at(-1) ?? tail;
    edge = p.left + (p.right - p.left) * 0.85;
  }
  return made.map((p, i) => p && { blocks: toBlocks(p.paras, body), original: originals[i]!, trimmed: p.trimmed });
}
