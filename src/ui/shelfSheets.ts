// 책장의 「보기와 순서」, 「책장 꾸미기」
import { SHELF_COLORS } from '../domain/reading';
import { PROPS, SORTS, WALLS } from '../domain/shelf';
import { setShelfColor, shelf, shelfColor } from '../store/settings';
import { flag } from './bookSheet';
import { h } from './dom';
import type { HomeView } from './home';
import { openSheet } from './sheet';
import { applyShelfColor } from './shelfColor';
import { propArt } from './stickers';

const BLUE = '#8fb4ff';

export function openViewSheet(home: HomeView): void {
  openSheet('보기와 순서', (close) => {
    const box = h('div', {});
    const draw = () => {
      const now = shelf(), focus = [...box.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
      const set = (change: Parameters<HomeView['change']>[0]) => () => { home.change(change); draw(); };
      const pick = (label: string, ...flags: Node[]) => h('div', { class: 'hb-pick', role: 'radiogroup', 'aria-label': label }, h('b', {}, label), h('div', { class: 'hb-flags' }, ...flags));
      box.replaceChildren(
        pick('보기', flag('꾸미는 책장', BLUE, now.view === 'shelf', set({ view: 'shelf' })), flag('카테고리별', BLUE, now.view === 'cat', set({ view: 'cat' }))),
        pick('책 크기', flag('크게', BLUE, !now.small, set({ small: false })), flag('작게', BLUE, now.small, set({ small: true }))),
        h('div', { class: 'hb-pick', role: 'radiogroup', 'aria-label': '책 순서' }, h('b', {}, '책 순서'),
          ...SORTS.map((s) => h('button', { class: 'hb-radio', role: 'radio', 'aria-checked': String(s.id === now.sort), onclick: set({ sort: s.id }) }, h('span', {}, s.name, h('small', {}, s.note))))),
        now.sort === 'my' ? h('button', { class: 'hb-flag on wide-flag', onclick: () => { close(); home.reorder(); } }, '자리 옮기기') : '');
      if (focus >= 0) box.querySelectorAll('button')[focus]?.focus();
    };
    draw();
    return [box];
  }, 'hb-sheet');
}

export function openDecoSheet(home: HomeView): void {
  openSheet('책장 꾸미기', () => {
    const box = h('div', {});
    const draw = () => {
      const now = shelf(), focus = [...box.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
      const cell = (role: 'radio' | 'checkbox', name: string, on: boolean, onclick: () => void, props: Record<string, string>, ...inside: Node[]) => h('button', { ...props, role, 'aria-label': name, 'aria-checked': String(on), onclick: () => { onclick(); draw(); } }, ...inside);
      const line = (label: string, role: string, ...cells: Node[]) => h('div', { class: 'hb-pick', role, 'aria-label': label }, h('b', {}, label), h('div', { class: 'hb-cells' }, ...cells));
      box.replaceChildren(
        line('벽지 무늬', 'radiogroup', ...WALLS.map((name, i) => cell('radio', name, i === now.wall, () => home.change({ wall: i }), { 'data-wall': String(i) }))),
        line('벽지 색', 'radiogroup', ...SHELF_COLORS.map((c) => cell('radio', c.name, c.bg === shelfColor(), () => { setShelfColor(c.bg); applyShelfColor(c.bg); home.change({}); }, { style: `background:${c.bg}` }))),
        line('소품 (두 개까지)', 'group', ...PROPS.map((p) => cell('checkbox', p.name, now.props.includes(p.id), () => home.change({ props: now.props.includes(p.id) ? now.props.filter((x) => x !== p.id) : [...now.props, p.id].slice(-2) }), {}, propArt(p.id)))));
      if (focus >= 0) box.querySelectorAll('button')[focus]?.focus();
    };
    draw();
    return [box];
  }, 'hb-sheet look');
}
