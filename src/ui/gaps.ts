// 못 읽은 쪽 알리기: 어느 쪽인지, 왜인지, 다시 읽거나 빼기
import type { Gap, PageRecord } from '../domain/types';
import { h } from './dom';
import { openSheet } from './sheet';

export interface GapActions { retry: () => void; drop: (pages: string[]) => void }

export const unread = (gaps: Gap[]): PageRecord[] => gaps.flatMap((g) => g.pages);

/** "9쪽", "3~10쪽", "3, 5쪽" */
export function pageNames(pages: PageRecord[]): string {
  const runs: [number, number][] = [];
  for (const { order } of pages) { const last = runs.at(-1); if (last && last[1] === order - 1) last[1] = order; else runs.push([order, order]); }
  return runs.map(([a, b]) => (a === b ? a : `${a}~${b}`)).join(', ') + '쪽';
}

/** all: 이 책에서 못 읽은 쪽 전부 (다시 읽기는 늘 전부 읽는다), here: 누른 자리의 쪽 */
export function openGapSheet(all: PageRecord[], here: PageRecord[], paid: boolean, act: GapActions): void {
  const reasons = here.filter((p) => p.error);
  openSheet('못 읽은 쪽', (close) => [
    h('p', {}, `${pageNames(here)}이 아직 책에 없어요. 사진은 이 기기에 남아 있어요.`),
    ...reasons.slice(0, 5).map((p) => h('p', { class: 'muted' }, `${p.order}쪽: ${p.error}`)),
    h('button', { class: 'wide primary', onclick: () => { close(); act.retry(); } }, `다시 읽기 (${all.length}쪽)`),
    h('p', { class: 'muted' }, paid ? '유료로 읽어서 비용이 들어요. 설정의 「사진 읽기」에서 바꿀 수 있어요.' : '무료로 읽어요. 설정의 「사진 읽기」에서 바꿀 수 있어요.'),
    h('button', { class: 'wide', onclick: () => { if (confirm(`${pageNames(here)}을 책에서 뺄까요? 사진도 지워져요.`)) { close(); act.drop(here.map((p) => p.id)); } } }, `${pageNames(here)} 빼기`),
  ]);
}
