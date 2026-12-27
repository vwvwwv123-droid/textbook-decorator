import 'fake-indexeddb/auto';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fromOldDoc, newBundle, type OldDoc } from '../domain/book';
import { backupName, makeBackup, readBackup } from './backup';
import { addBook, addMissingBooks, getDoc } from './db';

const doc: OldDoc = {
  id: 'a', title: '빵집의 숫자', createdAt: '2026-12-20T00:00:00Z', source: 'epub', engine: 'free', pages: 2, originalText: '아침\n빵 "세" 개', theme: 'mono',
  blocks: [{ kind: 'heading', level: 1, text: '아침' }, { kind: 'figure', caption: '', image: new Blob([new Uint8Array([1, 2, 250])], { type: 'image/png' }) }, { kind: 'paragraph', text: '빵 "세" 개' }],
  explanations: [], marks: { '2:0': 'pink' }, cover: { bg: '#123456', pop: '#ffffff', style: 'half', pic: 'none' }, chapters: [{ block: 0, title: '아침' }],
};
const zip = (json: unknown) => new Blob([zipSync({ 'backup.json': strToU8(JSON.stringify(json)) }) as Uint8Array<ArrayBuffer>]);

describe('백업 (D12)', () => {
  it('만들고 읽으면 책·형광펜·표지·그림·읽던 곳·못 읽은 쪽이 그대로', async () => {
    const one = fromOldDoc(doc, '2:0'), two = newBundle({ ...one.book, id: 'b' }, [{ photo: new Blob(['사진'], { type: 'image/jpeg' }), turns: 3 }]);
    const back = await readBackup(await makeBackup({ books: [one, two], settings: { shelfColor: '#dbe4dc' } }));
    const plain = (b: typeof one) => ({ ...b, images: b.images.map((x) => [x.id, x.blob.type, x.blob.size]) });
    expect(back.books.map(plain)).toEqual([one, two].map(plain));
    expect([...new Uint8Array(await back.books[0]!.images[0]!.blob.arrayBuffer())]).toEqual([1, 2, 250]);
    expect(back.settings).toEqual({ shelfColor: '#dbe4dc' });
  });
  it('예전에 만든 백업(1판)도 되살린다', async () => {
    const saved = { ...doc, blocks: doc.blocks.map((b) => (b.kind === 'figure' ? { ...b, image: { file: 'img/0', type: 'image/png' } } : b)) };
    const file = new Blob([zipSync({ 'backup.json': strToU8(JSON.stringify({ app: 'chaekku-backup', version: 1, docs: [saved], places: { a: '2:0' }, settings: {} })), 'img/0': new Uint8Array([1, 2, 250]) }) as Uint8Array<ArrayBuffer>]);
    const [b] = (await readBackup(file)).books;
    expect(b!.book).toMatchObject({ title: '빵집의 숫자', theme: 'mono', place: '1.2:0', cover: doc.cover });
    expect(b!.marks).toEqual([{ id: 'a/1.2:0', color: 'pink', text: '빵 "세" 개' }]);
    expect(b!.images[0]!.blob.size).toBe(3);
  });
  it('다른 파일·망가진 파일·더 새 버전은 이유를 말하고 거절', async () => {
    await expect(readBackup(new Blob(['안녕']))).rejects.toThrow('백업 파일이 아니에요');
    await expect(readBackup(zip({ app: '다른 앱' }))).rejects.toThrow('백업 파일이 아니에요');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 1, docs: [{ id: 'x' }] }))).rejects.toThrow('망가져');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 1, docs: [{ ...doc, blocks: [{ kind: 'figure', caption: '', image: { file: 'img/9', type: 'image/png' } }] }] }))).rejects.toThrow('망가져');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 3, books: [] }))).rejects.toThrow('더 새 버전');
    const { book, pages } = fromOldDoc(doc);
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 2, books: [{ book, pages, marks: [], images: [{ id: 'a/1/1', file: 'img/9', type: '' }] }] }))).rejects.toThrow('망가져');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 2, books: [{ book, pages: [{ id: 'z/1' }], marks: [], images: [] }] }))).rejects.toThrow('망가져');
  });
  it('이미 있는 책은 덮어쓰지 않는다', async () => {
    await addBook(fromOldDoc({ ...doc, marks: { '0:0': 'blue' } }));
    expect(await addMissingBooks([fromOldDoc(doc), fromOldDoc({ ...doc, id: 'b' })])).toBe(1);
    expect((await getDoc('a'))?.marks).toEqual({ '1.0:0': 'blue' });
    expect((await getDoc('b'))?.marks).toEqual({ '1.2:0': 'pink' });
  });
  it('파일 이름은 기기 시간의 날짜', () => expect(backupName(new Date(2026, 0, 5, 1))).toBe('책꾸-백업-2026-01-05.chaekku'));
});
