// 기기 DB (IndexedDB). 서버에 문서를 두지 않는다 (N1, 설계 D4)
// 표 넷: books(책 정보) · pages(쪽) · images(전자책 그림, 교재 사진) · marks(형광펜).
// 뒤의 셋은 번호가 "책/…"로 시작해서, 책 번호만 알면 한 권 것을 모두 찾는다.
import { assemble, fromOldDoc, insertPages, markId, pageId, pageOfBlock, photoId, type OldDoc, type PageDraft } from '../domain/book';
import type { UsageRecord } from '../domain/cost';
import type { BlockMarks, Edited } from '../domain/edit';
import type { Book, Bundle, Doc, ImageRecord, MarkRecord, PageRecord } from '../domain/types';
import { oldReadingPlace } from './settings';

const DB_NAME = 'textbook-decorator';
const VERSION = 2;
const PARTS = ['pages', 'images', 'marks'] as const;
/** 저장소가 대답하지 않을 때 기다리는 시간. 끝없이 기다리면 빈 화면만 보인다 */
const OPEN_LIMIT = 10_000;

/** 화면에 그대로 보여 줄 수 있는 말로 바꾼 저장 오류 */
export class StoreError extends Error {}

function explain(e: unknown): StoreError {
  if (e instanceof StoreError) return e;
  const full = (e as { name?: string } | null)?.name === 'QuotaExceededError';
  return new StoreError(full ? '저장 공간이 부족해서 저장하지 못했어요. 기기의 저장 공간을 비운 뒤 다시 해 주세요.' : '기기에 저장된 책을 읽거나 쓰지 못했어요. 앱을 닫았다가 다시 열어 주세요.');
}

type Store = (name: string) => IDBObjectStore;

function putBundle(store: Store, b: Bundle) {
  store('books').put(b.book);
  for (const part of PARTS) for (const x of b[part]) store(part).put(x);
}

/** 1판(책 한 권이 docs 표에 한 덩어리) → 2판. 한 번에 옮겨서, 중간에 실패하면 옛 모양 그대로 남는다.
 *  docs 표는 만일을 위해 지우지 않는다. 새 모양이 문제없다고 확인되면 다음 판에서 지운다 */
function upgrade(db: IDBDatabase, tx: IDBTransaction) {
  for (const name of ['books', ...PARTS]) db.createObjectStore(name, { keyPath: 'id' });
  if (!db.objectStoreNames.contains('docs')) return;
  tx.objectStore('docs').openCursor().onsuccess = (e) => {
    const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
    if (!cursor) return;
    const old = cursor.value as OldDoc;
    putBundle((name) => tx.objectStore(name), fromOldDoc(old, oldReadingPlace(old.id)));
    cursor.continue();
  };
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new Error('저장소가 대답하지 않음')); }, OPEN_LIMIT);
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      clearTimeout(timer); // 책이 많으면 옮기는 데 오래 걸릴 수 있다
      upgrade(req.result, req.transaction!);
    };
    req.onsuccess = () => { clearTimeout(timer); if (late) req.result.close(); else resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
  });
}

/** 한 묶음으로 처리한다. 하나라도 실패하면 모두 없던 일이 된다. fn은 끝난 뒤 결과를 꺼내는 함수를 돌려준다 */
async function run<T>(mode: IDBTransactionMode, fn: (store: Store) => () => T): Promise<T> {
  let db: IDBDatabase | undefined;
  try {
    const opened = db = await open();
    return await new Promise<T>((resolve, reject) => {
      const tx = opened.transaction([...opened.objectStoreNames], mode);
      tx.onerror = (e) => reject((e.target as IDBRequest).error ?? tx.error);
      tx.onabort = () => reject(tx.error);
      try {
        const result = fn((name) => tx.objectStore(name));
        tx.oncomplete = () => resolve(result());
      } catch (e) {
        reject(e);
        tx.abort();
      }
    });
  } catch (e) {
    throw explain(e);
  } finally {
    db?.close();
  }
}

const nothing = () => undefined;
/** "책/"로 시작하는 번호 전부. 글자 순서에서 / 바로 다음이 0이다 */
const partsOf = (book: string) => IDBKeyRange.bound(book + '/', book + '0', false, true);

// ---- 책 ----
export async function listBooks(): Promise<Book[]> {
  const all = await run('readonly', (s) => { const r = s('books').getAll() as IDBRequest<Book[]>; return () => r.result; });
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getDoc(id: string): Promise<Doc | undefined> {
  const found = await run('readonly', (s) => {
    const book = s('books').get(id) as IDBRequest<Book | undefined>;
    const [pages, images, marks] = PARTS.map((p) => s(p).getAll(partsOf(id)));
    return () => book.result && ({ book: book.result, pages: pages!.result, images: images!.result, marks: marks!.result } as Bundle);
  });
  return found && assemble(found);
}

export const addBook = (b: Bundle) => run('readwrite', (s) => { putBundle(s, b); return nothing; });

/** 책 정보 일부만 바꾼다. 글과 형광펜은 건드리지 않는다 */
export const patchBook = (id: string, change: Partial<Omit<Book, 'id'>>) => run('readwrite', (s) => {
  s('books').get(id).onsuccess = (e) => { const now = (e.target as IDBRequest<Book | undefined>).result; if (now) s('books').put({ ...now, ...change }); };
  return nothing;
});

export const deleteBook = (id: string) => run('readwrite', (s) => {
  s('books').delete(id);
  for (const p of PARTS) s(p).delete(partsOf(id));
  try { s('docs').delete(id); } catch { /* 처음부터 새 모양인 기기에는 옛 표가 없다 */ }
  return nothing;
});

// ---- 형광펜 ----
export const setMark = (book: string, at: string, mark: Omit<MarkRecord, 'id'> | null) => run('readwrite', (s) => {
  const id = markId(book, at);
  if (mark) s('marks').put({ id, ...mark } satisfies MarkRecord); else s('marks').delete(id);
  return nothing;
});

// ---- 쪽 ----
/** 아직 못 읽은 쪽 (안 읽음·실패), 순서대로 */
export async function unreadPages(book: string): Promise<PageRecord[]> {
  const pages = await run('readonly', (s) => { const r = s('pages').getAll(partsOf(book)) as IDBRequest<PageRecord[]>; return () => r.result; });
  return pages.filter((p) => p.status !== 'done').sort((a, b) => a.order - b.order);
}
export const pagePhoto = (page: string) => run('readonly', (s) => { const r = s('images').get(photoId(page)) as IDBRequest<ImageRecord | undefined>; return () => r.result?.blob; });
/** 쪽 저장. 다 읽은 쪽의 큰 사진은 지우고, 줄인 사진이 있으면 그 자리에 둔다 */
export const savePage = (page: PageRecord, images: ImageRecord[] = []) => run('readwrite', (s) => {
  s('pages').put(page);
  if (page.status === 'done') s('images').delete(photoId(page.id));
  for (const x of images) s('images').put(x);
  return nothing;
});
/** 이 쪽의 순서와 마지막 쪽의 순서 */
export const pageOrder = (book: string, page: string) => run('readonly', (s) => {
  const r = s('pages').getAll(partsOf(book)) as IDBRequest<PageRecord[]>;
  return () => ({ here: r.result.find((p) => p.id === page)?.order ?? 0, last: Math.max(0, ...r.result.map((p) => p.order)) });
});

/** 이미 있는 책에 쪽 더 넣기. after: 이 순서의 쪽 뒤 (없으면 맨 뒤) */
export const addPages = (id: string, drafts: PageDraft[], after?: number) => run('readwrite', (s) => {
  const book = s('books').get(id) as IDBRequest<Book | undefined>, pages = s('pages').getAll(partsOf(id)) as IDBRequest<PageRecord[]>;
  pages.onsuccess = () => { if (book.result) putBundle(s, { marks: [], ...insertPages(book.result, pages.result, drafts, after) }); };
  return nothing;
});

/** 한 칸 고치기. 글과 형광펜을 함께 바꾼다 */
export const changeBlock = (book: string, block: string, fn: (page: PageRecord, marks: BlockMarks) => Edited) => run('readwrite', (s) => {
  const at = markId(book, block);
  const page = s('pages').get(pageId(book, Number(pageOfBlock(block)))) as IDBRequest<PageRecord | undefined>;
  const marks = s('marks').getAll(IDBKeyRange.bound(at + ':', at + ';', false, true)) as IDBRequest<MarkRecord[]>; // 글자 순서에서 : 바로 다음이 ;이다
  marks.onsuccess = () => {
    if (!page.result) return;
    const made = fn(page.result, new Map(marks.result.map((m) => [Number(m.id.slice(at.length + 1)), { color: m.color, text: m.text }])));
    s('pages').put(made.page);
    for (const m of marks.result) s('marks').delete(m.id);
    for (const [i, m] of made.marks) s('marks').put({ id: `${at}:${i}`, ...m } satisfies MarkRecord);
  };
  return nothing;
});

/** 이 책의 교재 사진을 지우고, 앞으로도 남기지 않는다. 아직 못 읽은 쪽의 사진은 둔다 */
export const deletePhotos = (id: string) => run('readwrite', (s) => {
  const book = s('books').get(id) as IDBRequest<Book | undefined>, pages = s('pages').getAll(partsOf(id)) as IDBRequest<PageRecord[]>;
  pages.onsuccess = () => {
    for (const p of pages.result) if (p.status === 'done') s('images').delete(photoId(p.id));
    if (book.result) s('books').put({ ...book.result, keepPhotos: false });
  };
  return nothing;
});

/** 못 읽은 쪽 빼기 */
export const dropPages = (book: string, pages: string[]) => run('readwrite', (s) => {
  for (const id of pages) { s('pages').delete(id); s('images').delete(photoId(id)); }
  s('books').get(book).onsuccess = (e) => { const now = (e.target as IDBRequest<Book | undefined>).result; if (now) s('books').put({ ...now, pages: Math.max(0, now.pages - pages.length) }); };
  return nothing;
});

export async function listUsage(): Promise<UsageRecord[]> {
  const pages = await run('readonly', (s) => { const r = s('pages').getAll() as IDBRequest<PageRecord[]>; return () => r.result; });
  return pages.flatMap((p) => p.usage);
}

// ---- 백업 ----
export async function allBundles(): Promise<Bundle[]> {
  const { books, ...parts } = await run('readonly', (s) => {
    const [books, pages, images, marks] = ['books', ...PARTS].map((p) => s(p).getAll());
    return () => ({ books: books!.result as Book[], pages: pages!.result as PageRecord[], images: images!.result as ImageRecord[], marks: marks!.result as MarkRecord[] });
  });
  const out = new Map(books.map((book): [string, Bundle] => [book.id, { book, pages: [], images: [], marks: [] }]));
  for (const part of PARTS) for (const x of parts[part]) (out.get(x.id.slice(0, x.id.indexOf('/')))?.[part] as { id: string }[] | undefined)?.push(x);
  return [...out.values()];
}

/** 이 기기에 없는 책만 넣는다. 한 번에 저장해서, 실패하면 하나도 들어가지 않는다. 넣은 권수를 돌려준다 */
export async function addMissingBooks(bundles: Bundle[]): Promise<number> {
  const have = new Set((await listBooks()).map((b) => b.id));
  const fresh = bundles.filter((b) => !have.has(b.book.id));
  if (fresh.length) await run('readwrite', (s) => { for (const b of fresh) putBundle(s, b); return nothing; });
  return fresh.length;
}
