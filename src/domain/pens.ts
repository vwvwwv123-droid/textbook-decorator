// 낱말 단위 표시: 형광펜, 밑줄, 물결, 별표. 자리는 문장 안의 글자 순서다.
// 문장 전체를 칠한 것은 예전처럼 색 하나(color)로 저장하고, 나머지만 pens에 담는다.
import type { MarkColor, Pen, PenKind } from './types';

export interface PenTool { kind: PenKind; color: MarkColor }
interface Range { from: number; to: number }

export const words = (text: string): Range[] => [...text.matchAll(/\S+/g)].map((m) => ({ from: m.index, to: m.index + m[0].length }));

/** 앞뒤 빈칸을 뺀다. 남는 글자가 없으면 null */
function tidy<T extends Range>(text: string, p: T): T | null {
  let { from, to } = p;
  while (from < to && /\s/.test(text[from]!)) from++;
  while (to > from && /\s/.test(text[to - 1]!)) to--;
  return from < to ? { ...p, from, to } : null;
}
const cut = (text: string, p: Pen, r: Range): Pen[] => {
  if (p.to <= r.from || p.from >= r.to) return [p];
  if (p.kind === 'star') return []; // 별은 나눌 수 없다
  return [{ ...p, to: r.from }, { ...p, from: r.to }].flatMap((x) => tidy(text, x) ?? []);
};

/** text[from..to)에 칠한다. tool이 null이면 지우개. 같은 종류만 새 색으로 바꾸고, 형광펜 위의 밑줄은 둔다 */
export function paintRange(text: string, pens: Pen[], range: Range, tool: PenTool | null): Pen[] {
  const r = tidy(text, range);
  if (!r) return pens;
  if (!tool) return pens.flatMap((p) => cut(text, p, r));
  if (tool.kind === 'star') r.to = words(text).find((w) => w.to > r.from)?.to ?? r.to; // 별은 첫 낱말 앞에 하나만
  let made: Pen = { ...r, ...tool };
  const rest: Pen[] = [];
  for (const p of pens.flatMap((x) => (x.kind === tool.kind ? cut(text, x, r) : [x]))) {
    // 이어서 칠하면 사이의 빈칸까지 한 줄로 잇는다
    const [a, b] = p.from < made.from ? [p, made] : [made, p];
    if (p.kind === made.kind && p.kind !== 'star' && p.color === made.color && !text.slice(a.to, b.from).trim()) made = { ...made, from: a.from, to: b.to };
    else rest.push(p);
  }
  return [...rest, made].sort((a, b) => a.from - b.from);
}

/** 저장한 모양 → 표시 전부 */
export const allPens = (text: string, color: MarkColor | undefined, pens: Pen[] = []): Pen[] => (color ? [{ from: 0, to: text.length, kind: 'hl', color }, ...pens] : pens);
/** 표시 전부 → 저장할 모양 */
export function storePens(text: string, all: Pen[]): { color: MarkColor | null; pens: Pen[] } {
  const whole = all.find((p) => p.kind === 'hl' && p.from === 0 && p.to >= text.trimEnd().length);
  return { color: whole?.color ?? null, pens: all.filter((p) => p !== whole) };
}

/** 표시가 바뀌는 곳마다 자른다. 이어 붙이면 원래 글자다 */
export function segments(text: string, pens: Pen[]): { text: string; pens: Pen[] }[] {
  const at = [...new Set([0, text.length, ...pens.flatMap((p) => [p.from, p.to])])].filter((x) => x >= 0 && x <= text.length).sort((a, b) => a - b);
  return at.slice(1).map((to, i) => ({ text: text.slice(at[i], to), pens: pens.filter((p) => p.from < to && p.to > at[i]!) }));
}

/** 문장을 고쳤을 때 표시를 따라 옮긴다. 앞뒤로 같은 글자를 뺀 가운데가 바뀐 것으로 본다 */
export function rebase(pens: Pen[], old: string, now: string): Pen[] {
  let head = 0, tail = 0;
  while (head < old.length && head < now.length && old[head] === now[head]) head++;
  while (tail < old.length - head && tail < now.length - head && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  const move = (x: number, edge: number) => (x <= head ? x : x >= old.length - tail ? x + now.length - old.length : edge);
  return pens.flatMap((p) => tidy(now, { ...p, from: move(p.from, head), to: move(p.to, now.length - tail) }) ?? []);
}
