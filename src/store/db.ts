// 기기 DB (IndexedDB). 서버에 문서를 두지 않는다 (N1, 설계 D4)
// 표 넷: books(책 정보) · pages(쪽) · images(전자책 그림, 교재 사진) · marks(형광펜).
// 뒤의 셋은 번호가 "책/…"로 시작해서, 책 번호만 알면 한 권 것을 모두 찾는다.
import { assemble, fromOldDoc, insertPages, markId, pageId, pageOfBlock, photoId, type OldDoc, type PageDraft } from '../domain/book';
import type { UsageRecord } from '../domain/cost';
import { rewritePage, type BlockMarks, type DraftItem, type Edited } from '../domain/edit';
import type { Book, Bundle, Doc, ImageRecord, MarkColor, MarkRecord, PageRecord, Pen } from '../domain/types';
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
/** 읽은 값을 받아 이어서 할 일. 그 안에서 난 오류도 진짜 이유(저장 공간 부족 등)가 밖으로 나간다 */
type Then = <T>(req: IDBRequest, next: (value: T) => void) => void;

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
async function run<T>(mode: IDBTransactionMode, fn: (store: Store, then: Then) => () => T): Promise<T> {
  let db: IDBDatabase | undefined;
  try {
    const opened = db = await open();
    return await new Promise<T>((resolve, reject) => {
      const tx = opened.transaction([...opened.objectStoreNames], mode);
      tx.onerror = (e) => reject((e.target as IDBRequest).error ?? tx.error);
      tx.onabort = () => reject(tx.error);
      const guard = (work: () => void) => { try { work(); } catch (e) { reject(e); tx.abort(); } };
      guard(() => {
        const result = fn((name) => tx.objectStore(name), (req, next) => { req.onsuccess = () => guard(() => next(req.result)); });
        tx.oncomplete = () => resolve(result());
      });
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
/** 최근에 읽은 책이 앞에 온다 */
export async function listBooks(): Promise<Book[]> {
  const all = await run('readonly', (s) => { const r = s('books').getAll() as IDBRequest<Book[]>; return () => r.result; });
  const last = (b: Book) => (b.readAt && b.readAt > b.createdAt ? b.readAt : b.createdAt);
  return all.sort((a, b) => last(b).localeCompare(last(a)));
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
export const patchBook = (id: string, change: Partial<Omit<Book, 'id'>>) => run('readwrite', (s, then) => {
  then<Book | undefined>(s('books').get(id), (now) => { if (now) s('books').put({ ...now, ...change }); });
  return nothing;
});

export const deleteBook = (id: string) => run('readwrite', (s) => {
  s('books').delete(id);
  for (const p of PARTS) s(p).delete(partsOf(id));
  try { s('docs').delete(id); } catch { /* 처음부터 새 모양인 기기에는 옛 표가 없다 */ }
  return nothing;
});

// ---- 형광펜 ----
/** 표시 바꾸기. null은 지우기, 적지 않은 것은 그대로 둔다. 색도 메모도 없으면 기록을 지운다 */
export interface MarkChange { text: string; color?: MarkColor | null; memo?: string | null; pens?: Pen[] }
export const setMark = (book: string, at: string, change: MarkChange) => setMarks(book, [{ at, ...change }]);
/** 여러 문장을 한 번에. 하나라도 실패하면 모두 그대로다 */
export const setMarks = (book: string, changes: ({ at: string } & MarkChange)[]) => run('readwrite', (s, then) => {
  for (const change of changes) {
  const id = markId(book, change.at);
  then<MarkRecord | undefined>(s('marks').get(id), (now) => {
    const color = change.color === undefined ? now?.color : change.color, memo = change.memo === undefined ? now?.memo : change.memo, pens = change.pens ?? now?.pens ?? [];
    if (color || memo || pens.length) s('marks').put({ id, text: change.text, ...(color ? { color } : {}), ...(memo ? { memo } : {}), ...(pens.length ? { pens } : {}) } satisfies MarkRecord);
    else s('marks').delete(id);
  });
  }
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
export const addPages = (id: string, drafts: PageDraft[], after?: number) => run('readwrite', (s, then) => {
  const book = s('books').get(id) as IDBRequest<Book | undefined>;
  then<PageRecord[]>(s('pages').getAll(partsOf(id)), (pages) => { if (book.result) putBundle(s, { marks: [], ...insertPages(book.result, pages, drafts, after) }); });
  return nothing;
});

/** 한 칸 고치기. 글과 형광펜을 함께 바꾼다 */
export const changeBlock = (book: string, block: string, fn: (page: PageRecord, marks: BlockMarks) => Edited) => run('readwrite', (s, then) => {
  const at = markId(book, block);
  const page = s('pages').get(pageId(book, Number(pageOfBlock(block)))) as IDBRequest<PageRecord | undefined>;
  // 글자 순서에서 : 바로 다음이 ;이다
  then<MarkRecord[]>(s('marks').getAll(IDBKeyRange.bound(at + ':', at + ';', false, true)), (marks) => {
    if (!page.result) return;
    const made = fn(page.result, new Map(marks.map(({ id, ...m }) => [Number(id.slice(at.length + 1)), m])));
    s('pages').put(made.page);
    for (const m of marks) s('marks').delete(m.id);
    for (const [i, m] of made.marks) s('marks').put({ id: `${at}:${i}`, ...m } satisfies MarkRecord);
  });
  return nothing;
});

/** 편집 화면에서 고친 것을 한 번에 저장한다. items: 쪽 번호 → 남은 칸, scope: 화면에 나왔던 칸 */
export const rewritePages = (book: string, items: Map<string, DraftItem[]>, scope: ReadonlySet<string>) => run('readwrite', (s, then) => {
  for (const [n, list] of items) {
    const head = markId(book, n), page = s('pages').get(pageId(book, Number(n))) as IDBRequest<PageRecord | undefined>;
    // 이 쪽의 표시 전부. 글자 순서에서 . 바로 다음이 /이다
    then<MarkRecord[]>(s('marks').getAll(IDBKeyRange.bound(head + '.', head + '/', false, true)), (marks) => {
      if (!page.result) return;
      const by = new Map<string, BlockMarks>();
      for (const { id, ...m } of marks) {
        const [block, i] = id.slice(book.length + 1).split(':') as [string, string];
        by.set(block, (by.get(block) ?? new Map()).set(Number(i), m));
      }
      const made = rewritePage(page.result, by, list, scope);
      s('pages').put(made.page);
      for (const m of marks) s('marks').delete(m.id);
      for (const [block, list] of made.marks) for (const [i, m] of list) s('marks').put({ id: markId(book, `${block}:${i}`), ...m } satisfies MarkRecord);
    });
  }
  return nothing;
});

/** 이 책의 교재 사진을 지우고, 앞으로도 남기지 않는다. 아직 못 읽은 쪽의 사진은 둔다 */
export const deletePhotos = (id: string) => run('readwrite', (s, then) => {
  const book = s('books').get(id) as IDBRequest<Book | undefined>;
  then<PageRecord[]>(s('pages').getAll(partsOf(id)), (pages) => {
    for (const p of pages) if (p.status === 'done') s('images').delete(photoId(p.id));
    if (book.result) s('books').put({ ...book.result, keepPhotos: false });
  });
  return nothing;
});

/** 못 읽은 쪽 빼기 */
export const dropPages = (book: string, pages: string[]) => run('readwrite', (s, then) => {
  for (const id of pages) { s('pages').delete(id); s('images').delete(photoId(id)); }
  then<Book | undefined>(s('books').get(book), (now) => { if (now) s('books').put({ ...now, pages: Math.max(0, now.pages - pages.length) }); });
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
