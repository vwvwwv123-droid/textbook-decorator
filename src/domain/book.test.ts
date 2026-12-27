import { describe, expect, it } from 'vitest';
import { assemble, fillPage, fromOldDoc, markId, newBundle, type OldDoc } from './book';
import type { Block, Book } from './types';

const book: Book = { id: 'a', title: '책', createdAt: '2026-12-20T00:00:00Z', source: 'photo', engine: 'claude', pages: 3 };
const p = (text: string): Block => ({ kind: 'paragraph', text });
const usage = { model: 'm', inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, usd: 0.01 };
const photo = new Blob(['사진']);

describe('책 기록 (점검 보고서 7-1)', () => {
  it('가운데 쪽을 나중에 읽어도 뒤쪽 형광펜·해설이 제자리에 있다', () => {
    const b = newBundle(book, [{ reading: { blocks: [p('하나')], original: '하나' } }, { photo, turns: 1 }, { reading: { blocks: [p('셋')], original: '셋', explanations: [{ afterBlock: 0, text: '풀이' }] } }]);
    b.marks.push({ id: markId('a', '3.0:0'), color: 'pink', text: '셋' });
    const before = assemble(b);
    expect(before.gaps.map((g) => [g.at, g.pages.map((x) => x.order)])).toEqual([[1, [2]]]);
    expect(before.originalText).toBe('하나\n셋');

    // 한 번 실패하며 비용을 쓴 뒤 다시 읽었다
    b.pages[1] = fillPage({ ...b.pages[1]!, status: 'failed', usage: [usage] }, { blocks: [p('둘-1'), p('둘-2')], original: '둘-1\n둘-2', usage: [usage] }).page;
    const after = assemble(b);
    expect(after.gaps).toEqual([]);
    expect(after.blocks.map((x) => 'text' in x && x.text)).toEqual(['하나', '둘-1', '둘-2', '셋']);
    const marked = Object.keys(after.marks)[0]!.split(':')[0];
    expect(after.blocks.find((x) => x.id === marked)).toMatchObject({ text: '셋' });
    expect(after.notes).toEqual([{ after: '3.0', text: '풀이' }]);
    expect(after.usage).toHaveLength(2);
  });

  it('이어진 못 읽은 쪽은 한 자리로 묶는다', () => {
    const doc = assemble(newBundle(book, [{ reading: { blocks: [p('하나')] } }, { photo, turns: 0 }, { photo, turns: 0 }]));
    expect(doc.gaps).toHaveLength(1);
    expect(doc.gaps[0]!.pages).toHaveLength(2);
    expect(doc.originalText).toBeUndefined();
  });

  it('옛 책: 글·그림·해설·장·형광펜·읽던 곳·비용이 그대로 옮겨진다', () => {
    const image = new Blob(['그림'], { type: 'image/png' });
    const old: OldDoc = { ...book, theme: 'warm', blocks: [p('첫 문장. 둘째 문장.'), { kind: 'figure', caption: '', image }, p('끝')], explanations: [{ afterBlock: 2, text: '풀이' }],
      usage: [usage], originalText: '원문', chapters: [{ block: 0, title: '가' }, { block: 2, title: '나' }], marks: { '0:1': 'blue', '99:0': 'pink' } };
    const b = fromOldDoc(old, '2:0');
    expect(b.marks).toEqual([{ id: 'a/1.0:1', color: 'blue', text: '둘째 문장.' }]);
    expect(b.book).toEqual({ ...book, theme: 'warm', place: '1.2:0' });
    const doc = assemble(b);
    expect(doc.blocks.map(({ id: _, ...x }) => x)).toEqual(old.blocks);
    expect(doc.chapters).toEqual(old.chapters);
    expect(doc).toMatchObject({ originalText: '원문', notes: [{ after: '1.2', text: '풀이' }], usage: [usage], gaps: [] });
  });
});
