// 잘못 읽은 글자 고치기 (점검 보고서 B1). 원래 글자는 칸의 before에 남긴다.
// 한 문장을 고치면 같은 칸의 뒤 문장 순서가 바뀔 수 있어, 형광펜도 함께 옮긴다.
import { rebase } from './pens';
import { sentenceParts } from './reading';
import type { Block, MarkRecord, PageRecord, Shape, StoredBlock } from './types';

/** 문장 순서 → 형광펜·메모 (한 칸 안) */
export type BlockMarks = Map<number, Omit<MarkRecord, 'id'>>;
export interface Edited { page: PageRecord; marks: BlockMarks }

type TextBlock = Exclude<StoredBlock, { kind: 'figure' }>;
/** 모양을 바꿀 수 있는 칸. 이름이 있는 상자는 바꾸면 이름이 사라져서 뺀다 */
export const canShape = (b: Block) => b.kind === 'heading' || b.kind === 'paragraph' || (b.kind === 'note' && !b.title);
export const shapeOf = (b: Block): Shape => (b.kind === 'heading' ? 'head' : b.kind === 'note' ? 'box' : 'text');
/** 고른 모양대로 보이는 칸. 글자는 그대로다 */
export function shaped<B extends TextBlock>(b: B): TextBlock {
  if (!b.shape || !canShape(b) || shapeOf(b) === b.shape) return b;
  const { id, text, before, mine, shape } = b;
  const rest = { id, text, shape, ...(before === undefined ? {} : { before }), ...(mine ? { mine } : {}) };
  return shape === 'head' ? { ...rest, kind: 'heading', level: 2 } : shape === 'box' ? { ...rest, kind: 'note', title: '' } : { ...rest, kind: 'paragraph' };
}

/** 글자가 바뀐 표시. 낱말 표시도 따라 옮긴다 */
function follow(m: Omit<MarkRecord, 'id'>, text: string): Omit<MarkRecord, 'id'> {
  if (m.text === text || !m.pens) return { ...m, text };
  return { ...m, text, pens: rebase(m.pens, m.text, text) };
}

/** 한 번에 고치는 단위. 본문은 문장, 제목·코드·수식은 칸 전체 */
export function pieces(b: Block | StoredBlock): string[] {
  if (b.kind === 'figure') return [];
  return b.kind === 'paragraph' || b.kind === 'note' ? sentenceParts(b.text) : [b.text];
}

function change(page: PageRecord, block: string, next: (b: TextBlock) => StoredBlock): PageRecord {
  return { ...page, blocks: page.blocks.map((b) => (b.id === block && b.kind !== 'figure' ? next(b) : b)) };
}

/** 칸 block의 i번째 문장을 text로 바꾼다. 비우면 그 문장을 뺀다 */
export function editPiece(page: PageRecord, marks: BlockMarks, block: string, i: number, text: string): Edited {
  const b = page.blocks.find((x) => x.id === block);
  const old = b && b.kind !== 'figure' ? pieces(shaped(b)) : [];
  if (!b || b.kind === 'figure' || old[i] === undefined) return { page, marks };
  const oneLine = b.kind !== 'code' && b.kind !== 'math';
  const typed = oneLine ? text.replace(/\s+/g, ' ').trim() : text.trimEnd();
  const lead = oneLine ? /^\s*/.exec(old[i])![0] : '';
  const joined = old.map((p, k) => (k === i ? (typed ? lead + typed : '') : p)).join('');
  const whole = oneLine ? joined.trim() : joined;
  if (whole === b.text) return { page, marks };
  const before = b.before ?? b.text;
  const fresh = pieces(shaped({ ...b, text: whole })), shift = whole ? fresh.length - old.length : 0;
  const moved: BlockMarks = new Map();
  for (const [k, m] of marks) {
    if (k === i && !typed) continue;
    const to = k > i ? k + shift : k, now = fresh[to]?.trim();
    if (whole && now) moved.set(to, follow(m, now));
  }
  return {
    marks: moved,
    page: change(page, block, ({ before: _, ...rest }) => (whole === before || b.mine ? { ...rest, text: whole } : { ...rest, text: whole, before })),
  };
}

/** 읽은 그대로 되돌리기. 형광펜은 같은 글자를 찾아가고, 없으면 같은 순서에 둔다 */
export function restoreBlock(page: PageRecord, marks: BlockMarks, block: string): Edited {
  const b = page.blocks.find((x) => x.id === block);
  if (b?.gone) return { page: { ...page, blocks: page.blocks.map((x) => { if (x !== b) return x; const { gone: _, ...rest } = b; return rest; }) }, marks };
  if (!b || b.kind === 'figure' || b.before === undefined) return { page, marks };
  const text = b.before, old = pieces(shaped({ ...b, text })).map((s) => s.trim());
  const moved: BlockMarks = new Map();
  for (const [k, m] of marks) {
    const same = old.indexOf(m.text), to = old[k] === m.text ? k : same >= 0 ? same : k;
    if (old[to]) moved.set(to, follow(m, old[to]));
  }
  return { marks: moved, page: change(page, block, ({ before: _, ...rest }) => ({ ...rest, text })) };
}

// ---- 편집 화면: 여러 칸을 한꺼번에 ----

/** 편집을 마친 칸 하나. 쪽에 없는 번호면 직접 쓴 새 글이다 */
export interface DraftItem { id: string; text: string; shape: Shape }
/** 직접 쓴 칸의 번호. 저장을 두 번 해도 같은 칸이 되도록 미리 정한다 */
export const newBlockId = (page: string) => `${page}.m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 칸 전체를 고쳤을 때 문장마다의 표시를 옮긴다. 앞뒤로 같은 문장은 제자리를 찾아간다 */
function moveMarks(old: string[], now: string[], marks: BlockMarks): BlockMarks {
  let head = 0, tail = 0;
  while (head < old.length && head < now.length && old[head] === now[head]) head++;
  while (tail < old.length - head && tail < now.length - head && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  const moved: BlockMarks = new Map();
  for (const [k, m] of marks) {
    const to = k < head ? k : k >= old.length - tail ? k + now.length - old.length : Math.min(k, now.length - tail - 1);
    if (now[to] && !moved.has(to) && (k < head || to >= head)) moved.set(to, follow(m, now[to]));
  }
  return moved;
}

/** 한 쪽을 편집한 대로 다시 쓴다. scope: 편집 화면에 나왔던 칸 전부. 그 밖의 칸은 건드리지 않는다.
 *  교재에 있던 칸은 지워도 원래 글자를 남겨 「고친 곳」에서 되돌릴 수 있다. 같은 내용으로 두 번 불러도 결과가 같다 */
export function rewritePage(page: PageRecord, marks: Map<string, BlockMarks>, items: DraftItem[], scope: ReadonlySet<string>): { page: PageRecord; marks: Map<string, BlockMarks> } {
  const had = new Map(page.blocks.map((b) => [b.id, b])), kept = new Map(marks);
  const made = items.flatMap((item): StoredBlock[] => {
    const b = had.get(item.id), text = item.text.trim() ? (b?.kind === 'code' || b?.kind === 'math' ? item.text.trimEnd() : item.text.trim()) : '';
    if (b?.kind === 'figure') { const { gone: _, ...rest } = b; return [rest]; }
    if (!b) return text ? [{ kind: 'paragraph', id: item.id, text, mine: true, shape: item.shape }] : [];
    if (!text) return []; // 아래에서 지운 칸으로 다룬다
    const { before: was, shape: _, ...rest } = b, before = was ?? b.text;
    const shape = canShape(b) && item.shape !== shapeOf(b) ? { shape: item.shape } : {};
    const next: TextBlock = { ...rest, text, ...shape, ...(b.mine || text === before ? {} : { before }) };
    const mine = marks.get(b.id);
    if (mine) kept.set(b.id, moveMarks(pieces(shaped(b)).map((s) => s.trim()), pieces(shaped(next)).map((s) => s.trim()), mine));
    return [next];
  });
  const shown = new Set(made.map((b) => b.id));
  const first = page.blocks.findIndex((b) => scope.has(b.id));
  if (first < 0) return { page: { ...page, blocks: [...page.blocks, ...made] }, marks: kept };
  let last = page.blocks.length - 1;
  while (!scope.has(page.blocks[last]!.id)) last--;
  const middle = page.blocks.slice(first, last + 1), out = [...made];
  middle.forEach((b, i) => {
    if (shown.has(b.id)) return;
    if (scope.has(b.id)) kept.delete(b.id);
    if (b.mine && scope.has(b.id)) return;
    const hidden: StoredBlock = !scope.has(b.id) ? b : b.kind === 'figure' ? { ...b, gone: true } : { ...b, text: '', before: b.before ?? b.text };
    // 되돌렸을 때 제자리 가까이 오도록 원래 앞 칸 뒤에 둔다
    const prev = middle.slice(0, i).reverse().find((x) => out.some((y) => y.id === x.id));
    out.splice(prev ? out.findIndex((y) => y.id === prev.id) + 1 : 0, 0, hidden);
  });
  return { page: { ...page, blocks: [...page.blocks.slice(0, first), ...out, ...page.blocks.slice(last + 1)] }, marks: kept };
}
