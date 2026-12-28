// 책을 길게 눌렀을 때: 제목, 표지, 카테고리, 앞에 고정, 지우기
import { defaultCover } from '../domain/cover';
import { CATEGORY_COLORS } from '../domain/shelf';
import type { Book } from '../domain/types';
import { shelf } from '../store/settings';
import { coverWays, renderCover } from './cover';
import { h } from './dom';
import type { HomeActions, HomeView } from './home';
import { openSheet } from './sheet';
import { sticker } from './stickers';
import { toast } from './toast';

export const newCategoryId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
/** 색인 스티커 모양 단추 */
export const flag = (label: string, color: string, on: boolean, onclick: () => void) => h('button', { class: on ? 'hb-flag on' : 'hb-flag', role: 'radio', 'aria-checked': String(on), style: `--c:${color}`, onclick }, label);

/** 고른 것이 눈에 보인 다음에 접는다 */
const SHOW_CHOICE = 220;

export function openBookSheet(doc: Book, act: HomeActions, home: HomeView): void {
  openSheet('책 설정', (close) => {
    const cover = h('div', { class: 'hb-cover' }), name = h('div', { class: 'hb-name' });
    const ways = coverWays(doc, act.covers(doc.id), close);
    const draw = () => { cover.replaceChildren(renderCover(doc.title, doc.id, doc.cover, 260)); name.replaceChildren(doc.title); };
    draw();

    const button = (art: Parameters<typeof sticker>[0], label: string, onclick: () => void) => {
      const state = h('small', {});
      return { state, el: h('button', { onclick }, sticker(art), h('span', {}, label), state) };
    };
    // 아래로 펼치기. 한 번에 하나만 열린다
    const fold = (...inside: Node[]) => h('div', { class: 'hb-fold' }, h('div', {}, ...inside));
    const folds: { el: HTMLElement; by: HTMLElement }[] = [];
    const open = (el: HTMLElement | null) => folds.forEach((f) => { const on = f.el === el && !f.el.classList.contains('open'); f.el.classList.toggle('open', on); f.el.inert = !on; f.by.setAttribute('aria-expanded', String(on)); });

    const title = button('title', '제목', () => {
      const input = h('input', { type: 'text', value: doc.title, maxlength: '60', 'aria-label': '책 제목', enterkeyhint: 'done' });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
      input.addEventListener('blur', async () => {
        const typed = input.value.trim();
        if (typed && typed !== doc.title && await act.patch(doc, { title: typed })) home.redraw(doc);
        draw();
      }, { once: true });
      open(null);
      name.replaceChildren(input);
      input.focus();
      input.select();
    });

    const pictures = button('cover', '표지', () => open(coverFold));
    const coverFold = fold(h('div', { class: 'hb-stickers three' },
      button('camera', '표지 찍기', ways.camera).el, button('cover', '사진 고르기', ways.file).el, button('palette', '디자인과 색', ways.design).el), ...ways.inputs);

    const tag = button('tag', '카테고리', () => open(tagFold));
    const flags = h('div', { class: 'hb-flags', role: 'radiogroup', 'aria-label': '카테고리' });
    const choose = async (id: string | undefined) => {
      if (id !== doc.cat && !await act.patch(doc, { cat: id })) return;
      drawTags();
      home.layout();
      setTimeout(() => { if (tagFold.classList.contains('open')) open(null); }, SHOW_CHOICE);
    };
    const drawTags = () => {
      const { cats } = shelf(), mine = cats.find((c) => c.id === doc.cat);
      tag.state.textContent = mine?.name ?? '없음';
      flags.replaceChildren(...cats.map((c) => flag(c.name, c.color, c === mine, () => void choose(c.id))), flag('없음', '#aab0b8', !mine, () => void choose(undefined)), adder());
    };
    /** 「새로 만들기」를 누르면 그 자리에서 이름을 적는다 */
    const adder = () => {
      const add = h('button', { class: 'hb-flag new', onclick: () => {
        const input = h('input', { type: 'text', class: 'hb-flag new', maxlength: '12', 'aria-label': '새 카테고리 이름', placeholder: '이름', enterkeyhint: 'done' });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
        input.addEventListener('blur', () => {
          const typed = input.value.trim(), { cats } = shelf(), same = cats.find((c) => c.name === typed);
          if (!typed) return drawTags();
          const made = same ?? { id: newCategoryId(), name: typed, color: CATEGORY_COLORS[cats.length % CATEGORY_COLORS.length]! };
          if (!same) home.change({ cats: [...cats, made] });
          void choose(made.id);
        }, { once: true });
        add.replaceWith(input);
        input.focus();
      } }, '＋ 새로 만들기');
      return add;
    };
    const tagFold = fold(flags);
    drawTags();

    const pin = button('pin', '앞에 고정', async () => { if (await act.patch(doc, { pin: !doc.pin })) { drawPin(); home.layout(); } });
    const drawPin = () => { pin.state.textContent = doc.pin ? '켜짐' : '꺼짐'; pin.el.classList.toggle('off', !doc.pin); pin.el.setAttribute('aria-pressed', String(!!doc.pin)); };
    drawPin();

    folds.push({ el: coverFold, by: pictures.el }, { el: tagFold, by: tag.el });
    open(null);
    const free = shelf().sort !== 'my'; // 고정 위치에서는 자리를 직접 정해서 쓸 일이 없다
    return [
      h('div', { class: 'hb-top', style: `--b:${(doc.cover ?? defaultCover(doc.id)).bg}` }, cover), name,
      h('div', { class: free ? 'hb-stickers' : 'hb-stickers three' }, title.el, pictures.el, tag.el, free ? pin.el : null),
      coverFold, tagFold,
      h('button', { class: 'hb-remove', onclick: () => { close(); act.remove(doc.id); } }, '책 지우기'),
    ];
  }, 'hb-sheet hb-book');
}

/** 이름이 겹치면 알려 준다 */
export const sameName = () => toast('같은 이름의 카테고리가 이미 있어요.');
