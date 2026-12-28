// 책 기록 만들기·모으기. 저장소도 화면도 모른다.
import type { UsageRecord } from './cost';
import { shaped } from './edit';
import { sentenceParts } from './reading';
import type { Block, Book, Bundle, Doc, DocBlock, Explanation, ImageRecord, MarkColor, PageRecord, StoredBlock } from './types';

/** 한 쪽을 읽은 결과. 번호는 모두 이 쪽 안의 순서다 */
export interface Reading {
  blocks: Block[];
  original?: string;
  trimmed?: string[];
  explanations?: Explanation[];
  usage?: UsageRecord[];
  chapters?: { block: number; title: string }[];
}
/** 넣을 쪽: 이미 글자가 있거나, 사진이라 이제 읽어야 하거나 */
export type PageDraft = { reading: Reading } | { photo: Blob; turns: number };

export const pageId = (book: string, n: number) => `${book}/${n}`;
/** 칸 번호 "쪽.칸"에서 쪽 */
export const pageOfBlock = (block: string) => block.slice(0, block.indexOf('.'));
export const photoId = (page: string) => `${page}/photo`;
export const markId = (book: string, at: string) => `${book}/${at}`;

/** 읽은 결과를 쪽 기록에 채운다. 앞서 실패하며 쓴 비용은 남긴다 */
export function fillPage(page: PageRecord, r: Reading): { page: PageRecord; images: ImageRecord[] } {
  const n = page.id.slice(page.id.lastIndexOf('/') + 1);
  const id = (i: number) => `${n}.${i}`;
  const images: ImageRecord[] = [];
  const blocks = r.blocks.map((b, i): StoredBlock => {
    if (b.kind !== 'figure') return { ...b, id: id(i) };
    const { image, ...rest } = b;
    if (!image) return { ...rest, id: id(i) };
    const key = `${page.id}/${i}`;
    images.push({ id: key, blob: image });
    return { ...rest, id: id(i), image: key };
  });
  return {
    images,
    page: {
      id: page.id, order: page.order, status: 'done', blocks,
      ...(r.original === undefined ? {} : { original: r.original }),
      ...(r.trimmed?.length ? { trimmed: r.trimmed } : {}),
      notes: (r.explanations ?? []).map((x) => ({ after: id(x.afterBlock), text: x.text })),
      usage: [...page.usage, ...(r.usage ?? [])],
      ...(r.chapters?.length ? { chapters: r.chapters.map((c) => ({ block: id(c.block), title: c.title })) } : {}),
    },
  };
}

/** 새 책 */
export const newBundle = (book: Book, drafts: PageDraft[]): Bundle => ({ book, marks: [], ...newPages(book.id, drafts) });

/** 넣을 쪽들. 사진 쪽은 '아직 안 읽음'으로 들어간다. number: 첫 쪽의 번호(바뀌지 않음), order: 첫 쪽의 순서 */
export function newPages(book: string, drafts: PageDraft[], number = 1, order = 1): Pick<Bundle, 'pages' | 'images'> {
  const out: Pick<Bundle, 'pages' | 'images'> = { pages: [], images: [] };
  drafts.forEach((d, i) => {
    const page: PageRecord = { id: pageId(book, number + i), order: order + i, status: 'waiting', blocks: [], notes: [], usage: [] };
    if ('photo' in d) {
      out.pages.push({ ...page, turns: d.turns });
      out.images.push({ id: photoId(page.id), blob: d.photo });
    } else {
      const made = fillPage(page, d.reading);
      out.pages.push(made.page);
      for (const x of made.images) out.images.push(x);
    }
  });
  return out;
}

/** 이미 있는 책에 쪽 더 넣기. after: 이 순서의 쪽 뒤 (없으면 맨 뒤). 뒤로 밀린 쪽도 함께 돌려준다 */
export function insertPages(book: Book, pages: PageRecord[], drafts: PageDraft[], after?: number): Pick<Bundle, 'book' | 'pages' | 'images'> {
  const numbers = pages.map((p) => Number(p.id.slice(p.id.lastIndexOf('/') + 1)));
  const last = Math.max(0, ...pages.map((p) => p.order));
  // 예전에 만든 책은 여러 쪽이 한 덩어리라, 순서보다 쪽 수가 크다
  const at = after === undefined || after >= last ? Math.max(last, book.pages) : after;
  const made = newPages(book.id, drafts, Math.max(0, ...numbers) + 1, at + 1);
  const moved = pages.filter((p) => p.order > at).map((p) => ({ ...p, order: p.order + drafts.length }));
  return { book: { ...book, pages: book.pages + drafts.length }, pages: [...moved, ...made.pages], images: made.images };
}

/** 기록을 모아 화면이 쓰는 책으로 */
export function assemble({ book, pages, images, marks }: Bundle): Doc {
  const pictures = new Map(images.map((x) => [x.id, x.blob]));
  const doc: Doc = { ...book, blocks: [], asRead: [], edits: [], trimmed: [], photos: new Map(), notes: [], usage: [], marks: {}, pens: {}, memos: {}, gaps: [] };
  const place = (id: string) => Number(id.slice(id.indexOf('.') + 1));
  const withPicture = (b: Extract<StoredBlock, { kind: 'figure' }>): DocBlock => {
    const { image, ...rest } = b, blob = image === undefined ? undefined : pictures.get(image);
    return blob ? { ...rest, image: blob } : rest;
  };
  const originals: string[] = [], chapters: NonNullable<Doc['chapters']> = [];
  for (const p of [...pages].sort((a, b) => a.order - b.order)) {
    for (const u of p.usage) doc.usage.push(u);
    if (p.status !== 'done') {
      const last = doc.gaps.at(-1);
      if (last?.at === doc.blocks.length) last.pages.push(p); else doc.gaps.push({ at: doc.blocks.length, pages: [p] });
      continue;
    }
    const starts = new Map<string, number>(), top = doc.blocks.length;
    for (const b of p.blocks) {
      starts.set(b.id, doc.blocks.length);
      if (b.gone) doc.edits.push({ id: b.id, before: '그림', after: '' });
      else if (b.kind === 'figure') doc.blocks.push(withPicture(b));
      else {
        if (b.before !== undefined) doc.edits.push({ id: b.id, before: b.before, after: b.text });
        if (b.text || b.before === undefined) doc.blocks.push(shaped(b)); // 글자를 모두 지운 칸은 보이지 않는다
      }
    }
    // 원문 대조용: 직접 쓴 글은 빼고, 옮긴 칸은 교재 순서로, 고친 글자는 고치기 전으로
    const read = p.blocks.filter((b) => !b.mine).sort((a, b) => place(a.id) - place(b.id));
    for (const b of read) doc.asRead.push(b.kind === 'figure' ? withPicture(b) : { ...b, text: b.before ?? b.text });
    const photo = pictures.get(photoId(p.id));
    if (photo) doc.photos.set(p.id.slice(p.id.lastIndexOf('/') + 1), { order: p.order, photo });
    for (const t of p.trimmed ?? []) doc.trimmed.push(t);
    for (const n of p.notes) doc.notes.push(n);
    for (const c of p.chapters ?? []) chapters.push({ block: c.block === read[0]?.id ? top : starts.get(c.block) ?? doc.blocks.length, title: c.title }); // 첫 칸을 옮겨도 장은 쪽 맨 앞에서 시작한다
    if (p.original !== undefined) originals.push(p.original);
  }
  if (originals.length) doc.originalText = originals.join('\n');
  if (chapters.length) doc.chapters = chapters.sort((a, b) => a.block - b.block);
  for (const m of marks) {
    const at = m.id.slice(book.id.length + 1);
    if (m.color) doc.marks[at] = m.color;
    if (m.pens?.length) doc.pens[at] = m.pens;
    if (m.memo) doc.memos[at] = m.memo;
  }
  return doc;
}

/** 표시하거나 메모한 문장을 책 순서대로. penned: 칠한 문장 */
export function markedSentences(doc: Doc): { at: string; text: string; penned: boolean; memo: string | undefined }[] {
  const order = new Map(doc.blocks.map((b, i) => [b.id, i])), split = (at: string) => at.split(':') as [string, string];
  return [...new Set([doc.marks, doc.pens, doc.memos].flatMap((x) => Object.keys(x)))]
    .flatMap((at) => { const [block, n] = split(at), i = order.get(block); return i === undefined ? [] : [{ at, i, n: Number(n) }]; })
    .sort((a, b) => a.i - b.i || a.n - b.n)
    .flatMap(({ at, i, n }) => { const text = sentenceAt(doc.blocks[i], n); return text ? [{ at, text, penned: !!(doc.marks[at] || doc.pens[at]), memo: doc.memos[at] }] : []; });
}

/** 칸의 한 문장. 칠한 글자를 함께 적어 둘 때 쓴다 */
export function sentenceAt(b: Block | undefined, i: number): string | undefined {
  return b && 'text' in b ? sentenceParts(b.text)[i]?.trim() : undefined;
}

// ---- 옛 모양 (2026-12-27 이전): 책 한 권이 한 덩어리였다 ----

export interface OldDoc extends Omit<Book, 'place' | 'readAt'> {
  blocks: Block[];
  explanations: Explanation[];
  usage?: UsageRecord[];
  originalText?: string;
  chapters?: { block: number; title: string }[];
  /** "칸 순서:문장 순서" → 색 */
  marks?: Record<string, MarkColor>;
}

/** 옛 책 → 새 기록. 어디서 쪽이 나뉘는지는 저장하지 않았으므로 통째로 한 쪽에 담는다. place는 옛 "칸 순서:문장 순서" */
export function fromOldDoc(old: OldDoc, place?: string | null): Bundle {
  const { blocks, explanations, usage, originalText, chapters, marks, ...book } = old;
  const out = newBundle(book, [{ reading: { blocks, explanations: explanations ?? [], usage: usage ?? [], chapters: chapters ?? [], ...(originalText === undefined ? {} : { original: originalText }) } }]);
  const made = out.pages[0]!.blocks;
  const move = (at: string) => {
    const [b, s] = at.split(':').map(Number) as [number, number];
    return made[b] ? { at: `${made[b].id}:${s || 0}`, text: sentenceAt(blocks[b], s || 0) ?? '' } : null;
  };
  for (const [at, color] of Object.entries(marks ?? {})) {
    const m = move(at);
    if (m) out.marks.push({ id: markId(book.id, m.at), color, text: m.text });
  }
  const now = place ? move(place) : null;
  if (now) out.book = { ...out.book, place: now.at };
  return out;
}
