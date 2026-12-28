import { describe, expect, it } from 'vitest';
import { assemble, newBundle } from './book';
import { rewritePage, type BlockMarks, type DraftItem } from './edit';
import type { Block, Book, PageRecord } from './types';
import { verify } from './verify';

const book: Book = { id: 'a', title: '책', createdAt: '2026-12-28T00:00:00Z', source: 'photo', engine: 'free', pages: 1 };
const blocks: Block[] = [{ kind: 'heading', level: 1, text: '제목' }, { kind: 'paragraph', text: '하나다. 둘이다.' }, { kind: 'paragraph', text: '셋이다.' }];
const page = newBundle(book, [{ reading: { blocks, original: '제목\n하나다. 둘이다.\n셋이다.' } }]).pages[0]!;
const items: DraftItem[] = [{ id: '1.0', text: '제목', shape: 'head' }, { id: '1.1', text: '하나다. 둘이다.', shape: 'text' }, { id: '1.2', text: '셋이다.', shape: 'text' }];
const scope = new Set(['1.0', '1.1', '1.2', '1.mx']);
const doc = (p: PageRecord) => assemble({ book, pages: [p], images: [], marks: [] });
const texts = (p: PageRecord) => doc(p).blocks.map((b) => ('text' in b ? b.text : ''));
const read = (p: PageRecord) => doc(p).asRead.map((b) => ('text' in b ? b.text : '')).join('\n');
const none = new Map<string, BlockMarks>();

describe('편집 화면 저장', () => {
  it('그대로면 바뀌는 것이 없다', () => {
    expect(rewritePage(page, none, items, scope).page).toEqual(page);
  });
  it('글 넣기·옮기기·지우기를 해도 원문 대조는 교재 글로 한다', () => {
    const mine: DraftItem = { id: '1.mx', text: '내 글.', shape: 'box' };
    const r = rewritePage(page, none, [items[2]!, mine, items[0]!], scope);
    expect(texts(r.page)).toEqual(['셋이다.', '내 글.', '제목']);
    expect(doc(r.page).blocks[1]).toMatchObject({ kind: 'note', title: '', mine: true });
    expect(verify('제목\n하나다. 둘이다.\n셋이다.', read(r.page)).ok).toBe(true);
    expect(doc(r.page).edits).toEqual([{ id: '1.1', before: '하나다. 둘이다.', after: '' }]);
    // 앱이 가려질 때 한 번, 완료에서 또 한 번 저장해도 같다
    expect(rewritePage(r.page, none, [items[2]!, mine, items[0]!], scope).page).toEqual(r.page);
    // 저장한 뒤에 되돌린 것도 원래대로
    expect(texts(rewritePage(r.page, none, items, scope).page)).toEqual(['제목', '하나다. 둘이다.', '셋이다.']);
    expect(rewritePage(r.page, none, items, scope).page).toEqual(page);
  });
  it('문장을 앞에 끼워도 표시는 제 문장에 남는다', () => {
    const marks = new Map([['1.1', new Map([[1, { pens: [{ from: 0, to: 4, kind: 'hl' as const, color: 'pink' as const }], text: '둘이다.' }]])]]);
    const r = rewritePage(page, marks, [items[0]!, { ...items[1]!, text: '새 글. 하나다. 둘이다.' }, items[2]!], scope);
    expect([...r.marks.get('1.1')!.keys()]).toEqual([2]);
  });
  it('모양만 바꾸면 고친 글로 치지 않는다', () => {
    const r = rewritePage(page, none, [items[0]!, { ...items[1]!, shape: 'head' }, items[2]!], scope);
    expect(doc(r.page).blocks[1]!.kind).toBe('heading');
    expect(doc(r.page).edits).toEqual([]);
  });
  it('화면에 없던 칸은 건드리지 않는다', () => {
    const r = rewritePage(page, none, [{ ...items[1]!, text: '고침.' }], new Set(['1.1']));
    expect(texts(r.page)).toEqual(['제목', '고침.', '셋이다.']);
  });
});
