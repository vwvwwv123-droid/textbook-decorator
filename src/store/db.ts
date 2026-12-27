// 기기 DB (IndexedDB). 서버에 문서를 두지 않는다 (N1, 설계 D4)
import type { Doc } from '../domain/types';

const DB_NAME = 'textbook-decorator';
const VERSION = 1;
/** 저장소가 대답하지 않을 때 기다리는 시간. 끝없이 기다리면 빈 화면만 보인다 */
const OPEN_LIMIT = 10_000;

/** 화면에 그대로 보여 줄 수 있는 말로 바꾼 저장 오류 */
export class StoreError extends Error {}

function explain(e: unknown): StoreError {
  if (e instanceof StoreError) return e;
  const full = (e as { name?: string } | null)?.name === 'QuotaExceededError';
  return new StoreError(full ? '저장 공간이 부족해서 저장하지 못했어요. 기기의 저장 공간을 비운 뒤 다시 해 주세요.' : '기기에 저장된 책을 읽거나 쓰지 못했어요. 앱을 닫았다가 다시 열어 주세요.');
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new Error('저장소가 대답하지 않음')); }, OPEN_LIMIT);
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('docs')) {
        db.createObjectStore('docs', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      }
    };
    req.onsuccess = () => { clearTimeout(timer); if (late) req.result.close(); else resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  let db: IDBDatabase | undefined;
  try {
    const opened = db = await open();
    return await new Promise<T>((resolve, reject) => {
      const tx = opened.transaction('docs', mode);
      const req = fn(tx.objectStore('docs'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = (e) => reject((e.target as IDBRequest).error ?? tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (e) {
    throw explain(e);
  } finally {
    db?.close();
  }
}

export const saveDoc = (doc: Doc) => run('readwrite', (s) => s.put(doc)).then(() => undefined);
export const getDoc = (id: string) => run<Doc | undefined>('readonly', (s) => s.get(id));
export const deleteDoc = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined);
export async function listDocs(): Promise<Doc[]> {
  const all = await run<Doc[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 이 기기에 없는 책만 넣는다. 한 번에 저장해서, 실패하면 하나도 들어가지 않는다. 넣은 책을 돌려준다 */
export async function addMissingDocs(docs: Doc[]): Promise<Doc[]> {
  const have = new Set(await run('readonly', (s) => s.getAllKeys()));
  const fresh = docs.filter((d) => !have.has(d.id));
  if (fresh.length) await run('readwrite', (s) => fresh.map((d) => s.put(d)).at(-1)!);
  return fresh;
}
