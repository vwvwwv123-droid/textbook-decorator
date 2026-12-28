// 책을 오른쪽으로 밀면 책이 펼쳐진다. 안에 넣을 내용은 아직 정하지 않았다 (설계 D24)
import type { Book } from '../domain/types';
import { renderCover } from './cover';
import { h } from './dom';

const CLOSE_MS = 520;

export function openedBook(doc: Book, act: { read: () => void; review: () => void }): void {
  const dialog = h('dialog', { class: 'hb-open', 'aria-label': `${doc.title} 펼친 책` });
  let leaving = false;
  const shut = () => {
    if (leaving) return;
    leaving = true;
    dialog.classList.add('leaving');
    setTimeout(() => dialog.close(), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : CLOSE_MS);
  };
  const go = (next: () => void) => () => { dialog.close(); next(); };
  const pages = h('div', { class: 'hb-pages' }, h('div', { class: 'hb-page right' }), h('div', { class: 'hb-leaf' }, h('div', { class: 'hb-front' }, renderCover(doc.title, doc.id, doc.cover)), h('div', { class: 'hb-page left' })));
  dialog.append(h('p', { class: 'hb-open-title' }, doc.title), pages,
    h('div', { class: 'hb-actions' }, h('button', { class: 'hb-flag', onclick: go(act.review) }, '복습'), h('button', { class: 'hb-flag main', autofocus: true, onclick: go(act.read) }, '이어 읽기')));
  dialog.addEventListener('close', () => dialog.remove());
  // 단추가 아닌 곳을 누르면 덮는다
  dialog.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('button')) shut(); });
  document.body.append(dialog);
  dialog.showModal();
}
