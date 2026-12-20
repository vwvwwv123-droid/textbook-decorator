// 기기 DB (IndexedDB). 서버에 문서를 두지 않는다 (N1, 설계 D4)
import type { Doc } from '../domain/types';

const DB_NAME = 'textbook-decorator';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('docs')) {
        db.createObjectStore('docs', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('docs', mode);
      const req = fn(tx.objectStore('docs'));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? req.error ?? new Error('저장 실패'));
    });
  } finally {
    db.close();
  }
}

export const saveDoc = (doc: Doc) => run('readwrite', (s) => s.put(doc)).then(() => undefined);
export const getDoc = (id: string) => run<Doc | undefined>('readonly', (s) => s.get(id));
export const deleteDoc = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined);
export async function listDocs(): Promise<Doc[]> {
  const all = await run<Doc[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
