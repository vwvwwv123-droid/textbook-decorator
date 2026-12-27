import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { newBundle, type OldDoc } from '../domain/book';
import type { Book } from '../domain/types';
import { addBook, allBundles, deleteBook, dropPages, getDoc, listBooks, pagePhoto, patchBook, savePage, setMark, unreadPages } from './db';

const book = (id: string, createdAt = '2026-12-20T00:00:00Z'): Book => ({ id, title: id, createdAt, source: 'photo', engine: 'free', pages: 2 });
const bundle = (b: Book) => newBundle(b, [{ reading: { blocks: [{ kind: 'paragraph', text: '본문' }] } }, { photo: new Blob(['사진']), turns: 0 }]);
beforeEach(() => new Promise<void>((res, rej) => { const r = indexedDB.deleteDatabase('textbook-decorator'); r.onsuccess = () => res(); r.onerror = () => rej(r.error); }));

describe('기기 DB (N1)', () => {
  it('저장·읽기·최신순 목록·지우기. 이름이 비슷한 다른 책은 건드리지 않는다', async () => {
    await addBook(bundle(book('a')));
    await addBook(bundle(book('ab', '2026-12-21T00:00:00Z')));
    expect((await listBooks()).map((b) => b.id)).toEqual(['ab', 'a']);
    await deleteBook('a');
    expect(await getDoc('a')).toBeUndefined();
    expect(await unreadPages('a')).toEqual([]);
    expect((await getDoc('ab'))?.blocks[0]).toMatchObject({ kind: 'paragraph', text: '본문' });
  });

  it('형광펜과 책 정보는 따로 저장되어 서로 덮어쓰지 않는다', async () => {
    await addBook(bundle(book('a')));
    await Promise.all([setMark('a', '1.0:0', { color: 'pink', text: '본문' }), patchBook('a', { theme: 'warm' }), patchBook('a', { place: '1.0:0' })]);
    expect(await getDoc('a')).toMatchObject({ marks: { '1.0:0': 'pink' }, theme: 'warm', place: '1.0:0' });
    // 형광펜과 메모는 한쪽만 바꾸거나 지울 수 있고, 둘 다 없으면 기록이 사라진다
    await setMark('a', '1.0:0', { memo: '중요', text: '본문' });
    await setMark('a', '1.0:0', { color: null, text: '본문' });
    expect(await getDoc('a')).toMatchObject({ marks: {}, memos: { '1.0:0': '중요' } });
    await setMark('a', '1.0:0', { memo: null, text: '본문' });
    expect((await allBundles())[0]!.marks).toEqual([]);
  });

  it('최근에 읽은 책이 앞에 온다', async () => {
    await addBook(bundle(book('a')));
    await addBook(bundle(book('b', '2026-12-21T00:00:00Z')));
    await patchBook('a', { readAt: '2026-12-22T00:00:00Z' });
    expect((await listBooks()).map((b) => b.id)).toEqual(['a', 'b']);
  });

  it('쪽을 읽으면 사진을 지우고, 못 읽은 쪽은 사진을 남긴다. 뺄 수도 있다', async () => {
    await addBook(bundle(book('a')));
    const [page] = await unreadPages('a');
    await savePage({ ...page!, status: 'failed', error: '흐림' });
    expect(await pagePhoto('a/2')).toBeDefined();
    await savePage({ ...page!, status: 'done' });
    expect(await pagePhoto('a/2')).toBeUndefined();
    await addBook(bundle(book('b')));
    await dropPages('b', ['b/2']);
    expect(await getDoc('b')).toMatchObject({ pages: 1, gaps: [] });
  });

  it('옛 저장소(1판)의 책을 옮기고, 옛 기록은 남겨 둔다', async () => {
    const old: OldDoc = { ...book('old'), blocks: [{ kind: 'paragraph', text: '하나. 둘.' }], explanations: [], originalText: '하나. 둘.', marks: { '0:1': 'blue' } };
    await new Promise<void>((res) => {
      const r = indexedDB.open('textbook-decorator', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }).createIndex('createdAt', 'createdAt'); };
      r.onsuccess = () => { const tx = r.result.transaction('docs', 'readwrite'); tx.objectStore('docs').put(old); tx.objectStore('docs').put({ ...old, id: 'old2' }); tx.oncomplete = () => { r.result.close(); res(); }; };
    });
    expect(await listBooks()).toHaveLength(2);
    expect(await getDoc('old')).toMatchObject({ title: 'old', originalText: '하나. 둘.', marks: { '1.0:1': 'blue' }, gaps: [] });
    const left = () => new Promise<number>((res) => { const r = indexedDB.open('textbook-decorator'); r.onsuccess = () => { r.result.transaction('docs').objectStore('docs').count().onsuccess = (e) => { r.result.close(); res((e.target as IDBRequest<number>).result); }; }; });
    expect(await left()).toBe(2);
    await deleteBook('old'); // 지운 책은 옛 표에서도 지운다
    expect(await left()).toBe(1);
  });
});
