// 백업 파일 만들기·읽기 (설계 D12). 책꾸에서만 되살리는 용도이고, 책을 다른 앱에서 볼 수 있게 내보내는 기능이 아니다.
// 파일 = 압축(zip): backup.json(책·쪽·형광펜·꾸민 설정) + img/번호(전자책 그림, 못 읽은 쪽의 사진).
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { fromOldDoc, type OldDoc } from '../domain/book';
import type { Block, Book, Bundle, MarkRecord, PageRecord } from '../domain/types';

const APP = 'chaekku-backup';
/** 파일 모양을 바꾸면 올린다. 1: 책 한 권이 한 덩어리 (2026-12-27까지) */
const VERSION = 2;

export interface Backup {
  books: Bundle[];
  /** 책장 색처럼 꾸민 설정. API 키는 넣지 않는다 (N4) */
  settings: Record<string, string>;
}

/** 화면에 그대로 보여 줄 수 있는 오류 */
export class BackupError extends Error {}
const NOT_OURS = '책꾸 백업 파일이 아니에요. 이름이 「책꾸-백업」으로 시작하는 파일을 골라 주세요.';
const BROKEN = '백업 파일이 망가져 있어서 되살릴 수 없어요. 다른 백업 파일이 있으면 그걸로 해 주세요.';

type SavedImage = { file: string; type: string };
type Files = Record<string, Uint8Array>;

export async function makeBackup({ books, settings }: Backup): Promise<Blob> {
  const files: Zippable = {};
  let n = 0;
  const saved = [];
  for (const b of books) {
    const images = [];
    for (const { id, blob } of b.images) {
      const file = `img/${n++}`;
      files[file] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]; // 그림은 이미 압축돼 있다
      images.push({ id, file, type: blob.type } satisfies SavedImage & { id: string });
    }
    saved.push({ ...b, images });
  }
  files['backup.json'] = strToU8(JSON.stringify({ app: APP, version: VERSION, books: saved, settings }));
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
}

export async function readBackup(file: Blob): Promise<Backup> {
  let files: Files;
  try { files = unzipSync(new Uint8Array(await file.arrayBuffer())); } catch { throw new BackupError(NOT_OURS); }
  if (!files['backup.json']) throw new BackupError(NOT_OURS);
  let data: Record<string, unknown>;
  try { data = JSON.parse(strFromU8(files['backup.json'])) as Record<string, unknown>; } catch { throw new BackupError(BROKEN); }
  if (!isRecord(data) || data.app !== APP) throw new BackupError(NOT_OURS);
  if (typeof data.version !== 'number' || data.version > VERSION) throw new BackupError('더 새 버전의 책꾸에서 만든 백업이에요. 앱을 새로 연 뒤 다시 해 주세요.');
  const settings = texts(data.settings);
  if (data.version === 1) {
    const places = texts(data.places);
    return { books: list(data.docs).map((d) => { const old = toOldDoc(d, files); return fromOldDoc(old, places[old.id]); }), settings };
  }
  return { books: list(data.books).map((b) => toBundle(b, files)), settings };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const texts = (v: unknown) => (isRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {});

// 화면이 꼭 쓰는 값이 있는지 본다. 하나라도 없으면 책을 여는 순간 멈추므로 여기서 거절한다
function check(ok: boolean): asserts ok { if (!ok) throw new BackupError(BROKEN); }
function list(v: unknown): unknown[] { check(Array.isArray(v)); return v as unknown[]; }
/** 책 번호에 /가 있으면 다른 책의 쪽과 섞인다 */
const isBook = (v: unknown): v is Record<string, unknown> => isRecord(v) && [v.id, v.title, v.createdAt].every((x) => typeof x === 'string') && !(v.id as string).includes('/');
const isBlock = (b: unknown): b is Record<string, unknown> => isRecord(b) && (b.kind === 'figure' || typeof b.text === 'string');

function imageOf(v: unknown, files: Files): Blob {
  const { file, type } = (isRecord(v) ? v : {}) as Partial<SavedImage>, bytes = files[file ?? ''];
  if (!bytes) throw new BackupError(BROKEN);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: type ?? '' });
}

function toBundle(v: unknown, files: Files): Bundle {
  if (!isRecord(v) || !isBook(v.book)) throw new BackupError(BROKEN);
  const book = v.book as unknown as Book;
  /** 이 책의 기록인지 확인하며 꺼낸다 */
  const mine = (x: unknown) => { if (!isRecord(x) || typeof x.id !== 'string' || !x.id.startsWith(book.id + '/')) throw new BackupError(BROKEN); return x as Record<string, unknown> & { id: string }; };
  const pages = list(v.pages).map((p) => {
    const page = mine(p) as unknown as PageRecord;
    check(typeof page.order === 'number' && ['done', 'waiting', 'failed'].includes(page.status) && Array.isArray(page.notes) && Array.isArray(page.usage));
    check(list(page.blocks).every((b) => isBlock(b) && typeof b.id === 'string'));
    return page;
  });
  const marks = list(v.marks).map((m) => mine(m) as unknown as MarkRecord);
  const images = list(v.images).map((x) => ({ id: mine(x).id, blob: imageOf(x, files) }));
  return { book, pages, images, marks };
}

function toOldDoc(d: unknown, files: Files): OldDoc {
  if (!isBook(d) || !Array.isArray(d.explanations)) throw new BackupError(BROKEN);
  const blocks = list(d.blocks).map((b) => {
    if (!isBlock(b)) throw new BackupError(BROKEN);
    return (b.kind === 'figure' && b.image ? { ...b, image: imageOf(b.image, files) } : b) as Block;
  });
  return { ...d, blocks } as unknown as OldDoc;
}

/** 파일 이름. 날짜는 기기 시간으로 (표준시로 만들면 오전 9시 전에는 어제가 된다) */
export function backupName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `책꾸-백업-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.chaekku`;
}
