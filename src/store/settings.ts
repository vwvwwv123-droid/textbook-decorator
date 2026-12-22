// 기기 설정 (localStorage). 문서가 아니라 기기에 붙는 값만.
import type { ModelId } from '../domain/cost';
import { SHELF_COLORS, type PaperId } from '../domain/reading';
import type { EngineName } from '../domain/types';

function newDeviceId(): string {
  return Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
}

export function deviceId(): string {
  let id = localStorage.getItem('deviceId');
  if (!id) { id = newDeviceId(); localStorage.setItem('deviceId', id); }
  return id;
}

export const owner = () => localStorage.getItem('owner') ?? '';
export const setOwner = (name: string) => localStorage.setItem('owner', name.trim());

// ---- 엔진 (M4) ----
// API 키는 이 기기 브라우저에만 저장한다. 코드·저장소·서버에 두지 않는다 (N4).
export const engineName = (): EngineName => (localStorage.getItem('engine') === 'claude' ? 'claude' : 'free');
export const setEngineName = (n: EngineName) => localStorage.setItem('engine', n);
export const apiKey = () => localStorage.getItem('claudeApiKey') ?? '';
export const setApiKey = (k: string) => (k.trim() ? localStorage.setItem('claudeApiKey', k.trim()) : localStorage.removeItem('claudeApiKey'));
export const model = (): ModelId => (localStorage.getItem('claudeModel') as ModelId | null) ?? 'claude-opus-5-5';
export const setModel = (m: ModelId) => localStorage.setItem('claudeModel', m);
export const krwPerUsd = () => Number(localStorage.getItem('krwPerUsd')) || 1450;
export const setKrwPerUsd = (n: number) => localStorage.setItem('krwPerUsd', String(n));

// ---- 책장 색 ----
export const shelfColor = () => { const c = localStorage.getItem('shelfColor') ?? ''; return /^#[0-9a-f]{6}$/i.test(c) ? c : SHELF_COLORS[0]!.bg; };
export const setShelfColor = (c: string) => localStorage.setItem('shelfColor', c);

// ---- 읽기 화면 ----
export interface ReaderLook { size: number; line: number; font: 'serif' | 'sans'; paper: PaperId }
export function readerLook(): ReaderLook {
  // 태블릿은 눈에서 더 멀어서 조금 크게 시작한다
  const base: ReaderLook = { size: Math.min(innerWidth, innerHeight) >= 700 ? 21 : 18, line: 1.95, font: 'serif', paper: 'white' };
  try { return { ...base, ...(JSON.parse(localStorage.getItem('reader') ?? '{}') as Partial<ReaderLook>) }; } catch { return base; }
}
export const setReaderLook = (l: ReaderLook) => localStorage.setItem('reader', JSON.stringify(l));
/** 읽던 곳: "칸번호:문장번호" */
export const readingPlace = (id: string) => localStorage.getItem('place:' + id);
export const setReadingPlace = (id: string, place: string | null) => (place ? localStorage.setItem('place:' + id, place) : localStorage.removeItem('place:' + id));
/** 읽기 화면 사용법을 처음 한 번만 보여 준다 */
export const firstReading = () => { const first = !localStorage.getItem('readerSeen'); localStorage.setItem('readerSeen', '1'); return first; };
