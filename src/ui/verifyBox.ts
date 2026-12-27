// 원문 대조 결과 (F8)
import type { Doc } from '../domain/types';
import type { VerifyResult } from '../domain/verify';
import { h } from './dom';

/** 원문은 "앱이 읽은 글자"다. 사진과 스캔 PDF는 잘못 읽었을 수 있어서 책과 같다고 말하지 않는다 */
const SAME = {
  epub: '글자가 원문과 같아요',
  pdf: '읽은 글자가 빠짐없이 들어 있어요. 스캔한 PDF라면 잘못 읽은 글자가 있을 수 있어요',
  photo: '읽은 글자가 빠짐없이 들어 있어요. 잘못 읽은 글자가 있을 수 있으니 책과 비교해 주세요',
} as const;

export function verifyBox(doc: Pick<Doc, 'originalText' | 'source'>, r: VerifyResult): HTMLElement {
  if (doc.originalText === undefined) return h('div', { class: 'verify no-print muted' }, '원문 대조: 원문 기록이 없는 예전 문서예요.');
  if (r.ok) return h('div', { class: 'verify ok no-print', 'data-testid': 'verify' }, `✅ 원문 대조: ${SAME[doc.source]} (${r.sentences}문장)`);
  const label = { missing: '빠짐', added: '더해짐', changed: '바뀜' } as const;
  return h('details', { class: 'verify bad no-print', 'data-testid': 'verify' },
    h('summary', {}, `⚠ 원문 대조: 원문과 다른 곳 ${r.changes.length}군데`),
    h('ul', {}, ...r.changes.map((c) => h('li', {},
      h('b', {}, label[c.kind] + ' '),
      c.original ? h('div', {}, '원문: ', h('del', {}, c.original)) : null,
      c.shown ? h('div', {}, '화면: ', h('ins', {}, c.shown)) : null))));
}
