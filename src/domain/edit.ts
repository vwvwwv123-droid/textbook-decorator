// 잘못 읽은 글자 고치기 (점검 보고서 B1). 원래 글자는 칸의 before에 남긴다.
// 한 문장을 고치면 같은 칸의 뒤 문장 순서가 바뀔 수 있어, 형광펜도 함께 옮긴다.
import { sentenceParts } from './reading';
import type { Block, MarkColor, PageRecord, StoredBlock } from './types';

/** 문장 순서 → 형광펜 (한 칸 안) */
export type BlockMarks = Map<number, { color: MarkColor; text: string }>;
export interface Edited { page: PageRecord; marks: BlockMarks }

/** 한 번에 고치는 단위. 본문은 문장, 제목·코드·수식은 칸 전체 */
export function pieces(b: Block | StoredBlock): string[] {
  if (b.kind === 'figure') return [];
  return b.kind === 'paragraph' || b.kind === 'note' ? sentenceParts(b.text) : [b.text];
}

function change(page: PageRecord, block: string, next: (b: Exclude<StoredBlock, { kind: 'figure' }>) => StoredBlock): PageRecord {
  return { ...page, blocks: page.blocks.map((b) => (b.id === block && b.kind !== 'figure' ? next(b) : b)) };
}

/** 칸 block의 i번째 문장을 text로 바꾼다. 비우면 그 문장을 뺀다 */
export function editPiece(page: PageRecord, marks: BlockMarks, block: string, i: number, text: string): Edited {
  const b = page.blocks.find((x) => x.id === block);
  const old = b ? pieces(b) : [];
  if (!b || b.kind === 'figure' || old[i] === undefined) return { page, marks };
  const oneLine = b.kind !== 'code' && b.kind !== 'math';
  const typed = oneLine ? text.replace(/\s+/g, ' ').trim() : text.trimEnd();
  const lead = oneLine ? /^\s*/.exec(old[i])![0] : '';
  const joined = old.map((p, k) => (k === i ? (typed ? lead + typed : '') : p)).join('');
  const whole = oneLine ? joined.trim() : joined;
  if (whole === b.text) return { page, marks };
  const before = b.before ?? b.text;
  const fresh = pieces({ ...b, text: whole }), shift = whole ? fresh.length - old.length : 0;
  const moved: BlockMarks = new Map();
  for (const [k, m] of marks) {
    if (k === i && !typed) continue;
    const to = k > i ? k + shift : k, now = fresh[to]?.trim();
    if (whole && now) moved.set(to, { color: m.color, text: now });
  }
  return {
    marks: moved,
    page: change(page, block, ({ before: _, ...rest }) => (whole === before ? { ...rest, text: whole } : { ...rest, text: whole, before })),
  };
}

/** 읽은 그대로 되돌리기. 형광펜은 같은 글자를 찾아가고, 없으면 같은 순서에 둔다 */
export function restoreBlock(page: PageRecord, marks: BlockMarks, block: string): Edited {
  const b = page.blocks.find((x) => x.id === block);
  if (!b || b.kind === 'figure' || b.before === undefined) return { page, marks };
  const text = b.before, old = pieces({ ...b, text }).map((s) => s.trim());
  const moved: BlockMarks = new Map();
  for (const [k, m] of marks) {
    const same = old.indexOf(m.text), to = old[k] === m.text ? k : same >= 0 ? same : k;
    if (old[to]) moved.set(to, { color: m.color, text: old[to] });
  }
  return { marks: moved, page: change(page, block, ({ before: _, ...rest }) => ({ ...rest, text })) };
}
