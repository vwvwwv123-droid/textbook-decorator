// 칸 목록 → 화면 (M1은 기본 모양만. 테마는 M2)
import type { Block } from '../domain/types';
import { h } from './dom';

export function renderBlocks(blocks: Block[]): HTMLElement {
  const root = h('article', { class: 'doc' });
  for (const b of blocks) {
    switch (b.kind) {
      case 'heading': root.append(h(b.level === 1 ? 'h1' : b.level === 2 ? 'h2' : 'h3', {}, b.text)); break;
      case 'paragraph': root.append(h('p', {}, b.text)); break;
      case 'code': root.append(h('pre', {}, b.text)); break;
      case 'math': root.append(h('div', { class: 'math' }, b.text)); break;
      case 'note': root.append(h('div', { class: 'note' }, h('b', {}, b.title), h('p', {}, b.text))); break;
      case 'figure': root.append(h('p', { class: 'muted' }, '[그림] ' + b.caption)); break;
    }
  }
  return root;
}
