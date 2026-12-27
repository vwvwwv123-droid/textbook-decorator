import { describe, expect, it } from 'vitest';
import { assemble, insertPages, newBundle } from './book';
import { editPiece, restoreBlock, type BlockMarks } from './edit';
import type { Block, Book } from './types';

const book: Book = { id: 'b', title: 't', createdAt: '', source: 'photo', engine: 'free', pages: 1 };
const make = (...blocks: Block[]) => newBundle(book, [{ reading: { blocks } }]).pages[0]!;
const text = (p: ReturnType<typeof make>, i = 0) => (p.blocks[i] as { text: string }).text;
const marks = (...at: [number, string][]): BlockMarks => new Map(at.map(([i, t]) => [i, { color: 'pink', text: t }]));
const page = make({ kind: 'paragraph', text: '하나다. 둘이다. 셋이다.' }, { kind: 'heading', level: 2, text: '1. 재목. 하나' });

describe('editPiece (B1)', () => {
  it('한 문장만 바꾸고 원래 글자를 남긴다', () => {
    const r = editPiece(page, marks([1, '둘이다.']), '1.0', 1, '둘 이다.');
    expect(r.page.blocks[0]).toMatchObject({ text: '하나다. 둘 이다. 셋이다.', before: '하나다. 둘이다. 셋이다.' });
    expect(r.marks).toEqual(marks([1, '둘 이다.']));
  });
  it('문장이 늘거나 합쳐져도 뒤 형광펜이 제자리', () => {
    expect(editPiece(page, marks([2, '셋이다.']), '1.0', 0, '하나. 다.').marks).toEqual(marks([3, '셋이다.']));
    expect(editPiece(page, marks([2, '셋이다.']), '1.0', 0, '하나다').marks).toEqual(marks([1, '셋이다.']));
  });
  it('메모도 함께 옮긴다', () => {
    const memo: BlockMarks = new Map([[2, { memo: '외우기', text: '셋이다.' }]]);
    expect(editPiece(page, memo, '1.0', 0, '하나. 다.').marks).toEqual(new Map([[3, { memo: '외우기', text: '셋이다.' }]]));
  });
  it('비우면 그 문장과 형광펜을 뺀다', () => {
    const r = editPiece(page, marks([0, '하나다.'], [1, '둘이다.']), '1.0', 0, ' ');
    expect(text(r.page)).toBe('둘이다. 셋이다.');
    expect(r.marks).toEqual(marks([0, '둘이다.']));
  });
  it('제목은 통째로 고친다', () => expect(text(editPiece(page, new Map(), '1.1', 0, '1. 제목. 하나').page, 1)).toBe('1. 제목. 하나'));
  it('원래대로 다시 고치면 고친 흔적이 없다', () => {
    const once = editPiece(page, new Map(), '1.0', 0, '한나다.').page;
    expect(editPiece(once, new Map(), '1.0', 0, '하나다.').page).toEqual(page);
  });
  it('되돌리기: 형광펜이 같은 글자를 찾아간다', () => {
    const r = editPiece(page, marks([2, '셋이다.']), '1.0', 0, '');
    expect(restoreBlock(r.page, r.marks, '1.0')).toEqual({ page, marks: marks([2, '셋이다.']) });
  });
  it('통째로 뺀 칸은 책에서 안 보이고, 고친 곳과 읽은 그대로에는 남는다', () => {
    const r = editPiece(page, new Map(), '1.1', 0, '');
    const doc = assemble({ book, pages: [r.page], images: [], marks: [] });
    expect(doc.blocks).toHaveLength(1);
    expect(doc.asRead).toHaveLength(2);
    expect(doc.edits).toEqual([{ id: '1.1', before: '1. 재목. 하나', after: '' }]);
  });
});

describe('insertPages (C2)', () => {
  const three = newBundle({ ...book, pages: 3 }, ['가', '나', '다'].map((t) => ({ reading: { blocks: [{ kind: 'paragraph', text: t }] } })));
  const add = [{ reading: { blocks: [{ kind: 'paragraph' as const, text: '새' }] } }];
  const result = (after?: number) => {
    const r = insertPages(three.book, three.pages, add, after), changed = new Set(r.pages.map((p) => p.id));
    return assemble({ ...r, pages: [...three.pages.filter((p) => !changed.has(p.id)), ...r.pages], marks: [] });
  };
  it('가운데에 넣어도 칸 번호는 그대로', () => {
    expect(result(1).blocks.map((b) => [b.id, (b as { text: string }).text])).toEqual([['1.0', '가'], ['4.0', '새'], ['2.0', '나'], ['3.0', '다']]);
    expect(result(1).pages).toBe(4);
  });
  it('맨 뒤에 넣기', () => expect(result().blocks.at(-1)!.id).toBe('4.0'));
  it('한 덩어리로 옮겨 온 옛 책은 쪽 수 다음 순서로', () => {
    expect(insertPages({ ...book, pages: 10 }, [page], add).pages[0]).toMatchObject({ id: 'b/2', order: 11 });
  });
});
