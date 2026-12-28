// 펜: 종류와 색을 고르고 글자 위를 문지른다. 손가락 아래의 낱말을 찾는 일도 여기서 한다.
import { segments, words, type PenTool } from '../domain/pens';
import type { MarkColor, Pen, PenKind } from '../domain/types';
import { h } from './dom';

export const COLORS: readonly { id: MarkColor; name: string }[] = [{ id: 'yellow', name: '노랑' }, { id: 'pink', name: '분홍' }, { id: 'blue', name: '하늘' }, { id: 'green', name: '연두' }];
const KINDS: readonly { id: PenKind | 'erase'; name: string }[] = [{ id: 'hl', name: '형광펜' }, { id: 'ul', name: '밑줄' }, { id: 'wave', name: '물결' }, { id: 'star', name: '별표' }, { id: 'erase', name: '지우개' }];

/** 펜 고르는 판. 마지막에 쓴 펜은 앱을 닫을 때까지 기억한다 */
let kind: PenKind | 'erase' = 'hl', color: MarkColor = 'yellow';
/** 지금 펜. 지우개면 null */
export const penTool = (): PenTool | null => (kind === 'erase' ? null : { kind, color });

export function penBar(turn: (by: 1 | -1) => void): HTMLElement {
  const kinds = KINDS.map((k) => ({ on: () => k.id === kind, b: h('button', { role: 'radio', onclick: () => { kind = k.id; draw(); } }, k.name) }));
  const colors = COLORS.map((c) => ({ on: () => c.id === color && kind !== 'erase', b: h('button', { role: 'radio', 'aria-label': `펜 색 ${c.name}`, onclick: () => { color = c.id; if (kind === 'erase') kind = 'hl'; draw(); } }, h('i', { 'data-pen': c.id })) }));
  const draw = () => { for (const x of [...kinds, ...colors]) x.b.setAttribute('aria-checked', String(x.on())); };
  draw();
  return h('div', { class: 'r-pens' },
    h('div', { role: 'radiogroup', 'aria-label': '펜 종류' }, ...kinds.map((x) => x.b)),
    h('div', {}, h('button', { class: 'r-step', 'aria-label': '앞쪽으로', onclick: () => turn(-1) }, '‹'),
      h('div', { role: 'radiogroup', 'aria-label': '펜 색' }, ...colors.map((x) => x.b)),
      h('button', { class: 'r-step', 'aria-label': '다음 쪽으로', onclick: () => turn(1) }, '›')));
}

/** 문장에 낱말 표시를 그린다. 글자는 바꾸지 않는다 */
export function paintSentence(el: HTMLElement, color: MarkColor | undefined, pens: Pen[] = []): void {
  if (color) el.dataset.mark = color; else delete el.dataset.mark;
  const text = el.textContent ?? '';
  if (!pens.length) { if (el.childElementCount) el.textContent = text; return; }
  el.replaceChildren(...segments(text, pens).map((s) => {
    if (!s.pens.length) return document.createTextNode(s.text);
    const span = h('span', { class: 'pen' }, s.text);
    for (const p of s.pens) if (p.kind !== 'star' || text.startsWith(s.text, p.from)) span.dataset[p.kind] = p.color;
    return span;
  }));
}

export interface Hit { el: HTMLElement; from: number; to: number }
/** 화면의 이 자리에 있는 낱말 */
export function wordAt(flow: HTMLElement, x: number, y: number): Hit | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.s');
  if (!el || !flow.contains(el)) return null;
  const nodes: { node: Text; from: number }[] = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let length = 0;
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) { nodes.push({ node: n, from: length }); length += n.data.length; }
  const point = (at: number, end: boolean) => { const n = nodes.findLast((k) => (end ? k.from < at : k.from <= at)) ?? nodes[0]!; return [n.node, at - n.from] as const; };
  const range = document.createRange();
  let best: Hit | null = null, least = Infinity;
  for (const w of words(el.textContent ?? '')) {
    range.setStart(...point(w.from, false));
    range.setEnd(...point(w.to, true));
    for (const r of range.getClientRects()) {
      const far = Math.max(r.left - x, x - r.right, 0) + 4 * Math.max(r.top - y, y - r.bottom, 0);
      if (far < least) { least = far; best = { el, ...w }; }
    }
  }
  return best;
}
