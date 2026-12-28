import { describe, expect, it } from 'vitest';
import { arrange, NEW_SHELF, parseShelf, placeGroups, placeShelf, PROP_SPOT } from './shelf';
import type { Book } from './types';

const book = (id: string, title: string, day: number, more: Partial<Book> = {}): Book => ({ id, title, createdAt: `2026-12-${10 + day}T00:00:00Z`, source: 'pdf', engine: 'free', pages: 1, ...more });
const books = [book('a', '나무', 1), book('b', '가방', 3), book('c', '다리', 2)]; // 최근 읽은 순

describe('책장 순서', () => {
  const by = (sort: 'read' | 'add' | 'name' | 'my', order: string[] = [], list = books) => arrange(list, { sort, order, props: [] }).join('');
  it('읽은 순, 넣은 순, 제목 순', () => {
    expect([by('read'), by('add'), by('name')]).toEqual(['abc', 'bca', 'bac']);
  });
  it('고정한 책은 맨 앞에', () => expect(by('name', [], [books[0]!, books[1]!, { ...books[2]!, pin: true }])).toBe('cba'));
  it('고정 위치: 놓은 순서 그대로, 새 책은 맨 앞, 지운 책은 빠진다. 앞에 고정은 쓰지 않는다', () => {
    expect(by('my', ['c', '지운책', 'a', 'c'])).toBe('bca');
    expect(by('my', ['c', 'b', 'a'], [{ ...books[0]!, pin: true }, books[1]!, books[2]!])).toBe('cba');
  });
  it('소품은 한 자리를 차지하고, 고정 위치에서는 옮긴 자리에 있다', () => {
    expect(arrange(books, NEW_SHELF)).toEqual(['a', PROP_SPOT, 'b', 'c']);
    expect(arrange(books, { sort: 'my', props: ['cat'], order: ['a', 'b', 'c', PROP_SPOT] })).toEqual(['a', 'b', 'c', PROP_SPOT]);
    expect(arrange(books, { sort: 'my', props: [], order: ['a', PROP_SPOT, 'b', 'c'] })).toEqual(['a', 'b', 'c']);
    expect(arrange([], NEW_SHELF)).toEqual([PROP_SPOT]);
  });
});

describe('책 놓을 자리', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => 'b' + i);
  const firstRow = (width: number, small: boolean) => [...placeShelf(ids(40), width, small).spots.values()].filter((s) => s.y === 6).length;
  it('폰은 한 줄에 두 권, 줄이면 다섯 권', () => {
    for (const w of [320, 360, 412]) expect([firstRow(w, false), firstRow(w, true)]).toEqual([2, 5]);
    expect(firstRow(1280, false)).toBeGreaterThan(4);
    expect(firstRow(1280, true)).toBeGreaterThan(firstRow(1280, false));
  });
  it('카테고리: 자리가 되면 모두 표지, 모자라면 들어가는 만큼만 표지. 어떤 권수에도 넘치거나 겹치지 않는다', () => {
    const covers = (n: number, w = 332) => [...placeGroups([{ key: 'k', ids: ids(n) }], w, true).spots.values()].filter((s) => !s.spine).length;
    expect([covers(3), covers(5), covers(8)]).toEqual([3, 5, 3]);
    for (const width of [320, 360, 412, 800, 1280]) for (const small of [true, false]) for (let n = 1; n < 60; n++) {
      const l = placeGroups([{ key: 'k', ids: ids(n) }], width, small), spots = [...l.spots.values()];
      expect(spots).toHaveLength(n);
      expect(Math.max(...spots.map((s) => s.x + s.w))).toBeLessThanOrEqual(width - 11.9);
      spots.forEach((s, i) => { const next = spots[i + 1]; if (next && next.x > s.x) expect(next.x).toBeGreaterThanOrEqual(s.x + s.w); });
    }
  });
  it('빈 카테고리도 이름과 선반이 있다', () => {
    const l = placeGroups([{ key: 'k', ids: [] }], 360, false);
    expect([l.labels.length, l.boards.length]).toEqual([1, 1]);
  });
});

it('저장된 책장 설정이 깨져도 열린다', () => {
  for (const bad of [null, '', '{', 'null', '3', '{"cats":[null,{"id":1}],"props":"x","wall":9,"sort":"?","order":[1]}']) expect(parseShelf(bad)).toEqual(NEW_SHELF);
  const mine = { ...NEW_SHELF, view: 'cat' as const, small: true, props: [], cats: [{ id: 'x', name: '영어', color: '#ff8a5c' }] };
  expect(parseShelf(JSON.stringify(mine))).toEqual(mine);
});
