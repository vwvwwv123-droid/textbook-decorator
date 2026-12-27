// 기기 설정 (localStorage). 문서가 아니라 기기에 붙는 값만.
import type { ModelId } from '../domain/cost';
import { SHELF_COLORS, type PaperId } from '../domain/reading';
import type { EngineName } from '../domain/types';

// 저장소가 막혔거나 꽉 차도 화면이 멈추지 않게 한다. 저장하지 못한 값은 앱을 닫을 때까지만 기억한다.
const unsaved = new Map<string, string | null>();
function get(key: string): string | null {
  if (unsaved.has(key)) return unsaved.get(key)!;
  try { return localStorage.getItem(key); } catch { return null; }
}
/** 저장했으면 true */
function put(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    unsaved.delete(key);
    return true;
  } catch {
    unsaved.set(key, value);
    return false;
  }
}

function newDeviceId(): string {
  return Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
}

export function deviceId(): string {
  let id = get('deviceId');
  if (!id) { id = newDeviceId(); put('deviceId', id); }
  return id;
}

export const owner = () => get('owner') ?? '';
export const setOwner = (name: string) => put('owner', name.trim());

// ---- 엔진 (M4) ----
// API 키는 이 기기 브라우저에만 저장한다. 코드·저장소·서버에 두지 않는다 (N4).
export const engineName = (): EngineName => (get('engine') === 'claude' ? 'claude' : 'free');
export const setEngineName = (n: EngineName) => put('engine', n);
export const apiKey = () => get('claudeApiKey') ?? '';
export const setApiKey = (k: string) => (k.trim() ? put('claudeApiKey', k.trim()) : put('claudeApiKey', null));
export const model = (): ModelId => (get('claudeModel') as ModelId | null) ?? 'claude-opus-5-5';
export const setModel = (m: ModelId) => put('claudeModel', m);
export const krwPerUsd = () => Number(get('krwPerUsd')) || 1450;
export const setKrwPerUsd = (n: number) => put('krwPerUsd', String(n));

// ---- 책장 색 ----
export const shelfColor = () => { const c = get('shelfColor') ?? ''; return /^#[0-9a-f]{6}$/i.test(c) ? c : SHELF_COLORS[0]!.bg; };
export const setShelfColor = (c: string) => put('shelfColor', c);

// ---- 읽기 화면 ----
export interface ReaderLook { size: number; line: number; font: 'serif' | 'sans'; paper: PaperId }
export function readerLook(): ReaderLook {
  // 태블릿은 눈에서 더 멀어서 조금 크게 시작한다
  const base: ReaderLook = { size: Math.min(innerWidth, innerHeight) >= 700 ? 21 : 18, line: 1.95, font: 'serif', paper: 'white' };
  try { return { ...base, ...(JSON.parse(get('reader') ?? '{}') as Partial<ReaderLook>) }; } catch { return base; }
}
export const setReaderLook = (l: ReaderLook) => put('reader', JSON.stringify(l));
/** 읽던 곳: "칸번호:문장번호" */
export const readingPlace = (id: string) => get('place:' + id);
export const setReadingPlace = (id: string, place: string | null) => (place ? put('place:' + id, place) : put('place:' + id, null));
/** 읽기 화면 사용법을 처음 한 번만 보여 준다 */
export const firstReading = () => { const first = !get('readerSeen'); put('readerSeen', '1'); return first; };

// ---- 백업 ----
/** 마지막으로 백업 파일을 만든 때 (ISO) */
export const lastBackup = () => get('lastBackup');
export const setLastBackup = (iso: string) => put('lastBackup', iso);
/** 백업에 넣는 설정. API 키와 기기번호는 넣지 않는다 */
const LOOK_KEYS = ['shelfColor', 'reader', 'owner'];
export const savedLook = (): Record<string, string> => Object.fromEntries(LOOK_KEYS.flatMap((k) => { const v = get(k); return v ? [[k, v]] : []; }));
/** 이 기기에서 이미 고른 설정은 그대로 둔다 */
export const restoreLook = (saved: Record<string, string>) => { for (const k of LOOK_KEYS) if (saved[k] && get(k) === null) put(k, saved[k]!); };
