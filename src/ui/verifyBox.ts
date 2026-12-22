// 원문 대조 결과 (F8)
import type { VerifyResult } from '../domain/verify';
import { h } from './dom';

export function verifyBox(original: string | undefined, r: VerifyResult): HTMLElement {
  if (original === undefined) return h('div', { class: 'verify no-print muted' }, '원문 대조: 원문 기록이 없는 예전 문서예요.');
  if (r.ok) return h('div', { class: 'verify ok no-print', 'data-testid': 'verify' }, `✅ 원문 대조: 글자가 원문과 같아요 (${r.sentences}문장)`);
  const label = { missing: '빠짐', added: '더해짐', changed: '바뀜' } as const;
  return h('details', { class: 'verify bad no-print', 'data-testid': 'verify' },
    h('summary', {}, `⚠ 원문 대조: 원문과 다른 곳 ${r.changes.length}군데`),
    h('ul', {}, ...r.changes.map((c) => h('li', {},
      h('b', {}, label[c.kind] + ' '),
      c.original ? h('div', {}, '원문: ', h('del', {}, c.original)) : null,
      c.shown ? h('div', {}, '화면: ', h('ins', {}, c.shown)) : null))));
}
