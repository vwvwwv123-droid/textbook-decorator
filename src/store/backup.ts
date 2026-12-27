// 백업 파일 만들기·읽기 (설계 D12). 책꾸에서만 되살리는 용도이고, 책을 다른 앱에서 볼 수 있게 내보내는 기능이 아니다.
// 파일 = 압축(zip): backup.json(책·형광펜·표지·읽던 곳·꾸민 설정) + img/번호(전자책 그림).
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { Block, Doc } from '../domain/types';

const APP = 'chaekku-backup';
/** 파일 모양을 바꾸면 올린다 */
const VERSION = 1;

export interface Backup {
  docs: Doc[];
  /** 책 번호 → 읽던 곳 */
  places: Record<string, string>;
  /** 책장 색처럼 꾸민 설정. API 키는 넣지 않는다 (N4) */
  settings: Record<string, string>;
}

/** 화면에 그대로 보여 줄 수 있는 오류 */
export class BackupError extends Error {}
const NOT_OURS = '책꾸 백업 파일이 아니에요. 이름이 「책꾸-백업」으로 시작하는 파일을 골라 주세요.';
const BROKEN = '백업 파일이 망가져 있어서 되살릴 수 없어요. 다른 백업 파일이 있으면 그걸로 해 주세요.';

type SavedImage = { file: string; type: string };

export async function makeBackup({ docs, places, settings }: Backup): Promise<Blob> {
  const files: Zippable = {};
  let n = 0;
  const saved = [];
  for (const d of docs) {
    const blocks = [];
    for (const b of d.blocks) {
      if (b.kind !== 'figure' || !b.image) { blocks.push(b); continue; }
      const file = `img/${n++}`;
      files[file] = [new Uint8Array(await b.image.arrayBuffer()), { level: 0 }]; // 그림은 이미 압축돼 있다
      blocks.push({ ...b, image: { file, type: b.image.type } satisfies SavedImage });
    }
    saved.push({ ...d, blocks });
  }
  files['backup.json'] = strToU8(JSON.stringify({ app: APP, version: VERSION, docs: saved, places, settings }));
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
}

export async function readBackup(file: Blob): Promise<Backup> {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(new Uint8Array(await file.arrayBuffer())); } catch { throw new BackupError(NOT_OURS); }
  if (!files['backup.json']) throw new BackupError(NOT_OURS);
  let data: Record<string, unknown>;
  try { data = JSON.parse(strFromU8(files['backup.json'])) as Record<string, unknown>; } catch { throw new BackupError(BROKEN); }
  if (!isRecord(data) || data.app !== APP) throw new BackupError(NOT_OURS);
  if (typeof data.version !== 'number' || data.version > VERSION) throw new BackupError('더 새 버전의 책꾸에서 만든 백업이에요. 앱을 새로 연 뒤 다시 해 주세요.');
  if (!Array.isArray(data.docs)) throw new BackupError(BROKEN);
  return { docs: data.docs.map((d) => toDoc(d, files)), places: texts(data.places), settings: texts(data.settings) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const texts = (v: unknown) => (isRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {});

/** 화면이 꼭 쓰는 값이 있는지 본다. 하나라도 없으면 책을 여는 순간 멈추므로 여기서 거절한다 */
function toDoc(d: unknown, files: Record<string, Uint8Array>): Doc {
  if (!isRecord(d) || ![d.id, d.title, d.createdAt].every((v) => typeof v === 'string') || !Array.isArray(d.blocks) || !Array.isArray(d.explanations)) throw new BackupError(BROKEN);
  const blocks = d.blocks.map((b: unknown) => {
    if (!isRecord(b)) throw new BackupError(BROKEN);
    if (b.kind !== 'figure') {
      if (typeof b.text !== 'string') throw new BackupError(BROKEN);
      return b as Block;
    }
    if (!b.image) return b as Block;
    const { file, type } = b.image as SavedImage, bytes = files[file];
    if (!bytes) throw new BackupError(BROKEN);
    return { ...b, image: new Blob([bytes as Uint8Array<ArrayBuffer>], { type }) } as Block;
  });
  return { ...d, blocks } as unknown as Doc;
}

/** 파일 이름. 날짜는 기기 시간으로 (표준시로 만들면 오전 9시 전에는 어제가 된다) */
export function backupName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `책꾸-백업-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.chaekku`;
}
