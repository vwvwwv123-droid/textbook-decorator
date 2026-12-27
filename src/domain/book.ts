// 책 기록 만들기·모으기. 저장소도 화면도 모른다.
import type { UsageRecord } from './cost';
import { sentenceParts } from './reading';
import type { Block, Book, Bundle, Doc, Explanation, ImageRecord, MarkColor, PageRecord, StoredBlock } from './types';

/** 한 쪽을 읽은 결과. 번호는 모두 이 쪽 안의 순서다 */
export interface Reading {
  blocks: Block[];
  original?: string;
  explanations?: Explanation[];
  usage?: UsageRecord[];
  chapters?: { block: number; title: string }[];
}
/** 넣을 쪽: 이미 글자가 있거나, 사진이라 이제 읽어야 하거나 */
export type PageDraft = { reading: Reading } | { photo: Blob; turns: number };

export const pageId = (book: string, n: number) => `${book}/${n}`;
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
      notes: (r.explanations ?? []).map((x) => ({ after: id(x.afterBlock), text: x.text })),
      usage: [...page.usage, ...(r.usage ?? [])],
      ...(r.chapters?.length ? { chapters: r.chapters.map((c) => ({ block: id(c.block), title: c.title })) } : {}),
    },
  };
}

/** 새 책. 사진 쪽은 '아직 안 읽음'으로 들어간다 */
export function newBundle(book: Book, drafts: PageDraft[]): Bundle {
  const out: Bundle = { book, pages: [], images: [], marks: [] };
  drafts.forEach((d, i) => {
    const page: PageRecord = { id: pageId(book.id, i + 1), order: i + 1, status: 'waiting', blocks: [], notes: [], usage: [] };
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

/** 기록을 모아 화면이 쓰는 책으로 */
export function assemble({ book, pages, images, marks }: Bundle): Doc {
  const pictures = new Map(images.map((x) => [x.id, x.blob]));
  const doc: Doc = { ...book, blocks: [], notes: [], usage: [], marks: {}, gaps: [] };
  const originals: string[] = [], chapters: NonNullable<Doc['chapters']> = [];
  for (const p of [...pages].sort((a, b) => a.order - b.order)) {
    for (const u of p.usage) doc.usage.push(u);
    if (p.status !== 'done') {
      const last = doc.gaps.at(-1);
      if (last?.at === doc.blocks.length) last.pages.push(p); else doc.gaps.push({ at: doc.blocks.length, pages: [p] });
      continue;
    }
    const from = doc.blocks.length;
    for (const b of p.blocks) {
      if (b.kind !== 'figure') { doc.blocks.push(b); continue; }
      const { image, ...rest } = b, blob = image === undefined ? undefined : pictures.get(image);
      doc.blocks.push(blob ? { ...rest, image: blob } : rest);
    }
    for (const n of p.notes) doc.notes.push(n);
    for (const c of p.chapters ?? []) chapters.push({ block: from + Math.max(0, p.blocks.findIndex((b) => b.id === c.block)), title: c.title });
    if (p.original !== undefined) originals.push(p.original);
  }
  if (originals.length) doc.originalText = originals.join('\n');
  if (chapters.length) doc.chapters = chapters;
  for (const m of marks) doc.marks[m.id.slice(book.id.length + 1)] = m.color;
  return doc;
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
