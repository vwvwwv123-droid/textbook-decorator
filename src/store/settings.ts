// 기기 설정 (localStorage). 문서가 아니라 기기에 붙는 값만.
import type { ModelId } from '../domain/cost';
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
