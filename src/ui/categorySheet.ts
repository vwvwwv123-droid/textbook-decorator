// 카테고리 편집: 색인 스티커를 끌어서 순서, 누르면 그 자리에서 이름·색·지우기
import { CATEGORY_COLORS, type Category } from '../domain/shelf';
import type { Book } from '../domain/types';
import { shelf } from '../store/settings';
import { newCategoryId, sameName } from './bookSheet';
import { h } from './dom';
import type { HomeView } from './home';
import { openSheet } from './sheet';
import { toast } from './toast';

const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE = 'cubic-bezier(.3,.8,.3,1)';

export function openCategorySheet(docs: Book[], home: HomeView): void {
  openSheet('카테고리 편집', () => {
    const list = h('div', { class: 'hb-cats' });
    const row = new Map<HTMLElement, string>();
    // 창은 그대로 두고 바뀐 줄만 움직인다
    const slide = (change: () => void, skip?: HTMLElement) => {
      const before = new Map([...list.children].map((e) => [e, e.getBoundingClientRect().top]));
      change();
      if (!still()) for (const e of list.children) { const d = (before.get(e) ?? NaN) - e.getBoundingClientRect().top; if (d && e !== skip) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: EASE }); }
    };
    const grow = (el: HTMLElement, out = false) => {
      const frames = [{ height: '0px', opacity: 0, marginBottom: '0px' }, { height: el.offsetHeight + 'px', opacity: 1 }];
      el.style.overflow = 'hidden';
      return el.animate(out ? frames.reverse() : frames, { duration: still() ? 0 : 240, easing: EASE }).finished.catch(() => {}).then(() => { el.style.overflow = ''; });
    };
    const update = (id: string, change: Partial<Category>) => home.change({ cats: shelf().cats.map((c) => (c.id === id ? { ...c, ...change } : c)) });

    function make(c: Category): HTMLElement {
      const count = docs.filter((d) => d.cat === c.id).length;
      const name = h('button', { class: 'hb-cat-name', 'aria-expanded': 'false', onclick: () => toggle() }, c.name);
      const grip = h('button', { class: 'hb-grip', 'aria-label': `${c.name} 순서 바꾸기` });
      const input = h('input', { type: 'text', value: c.name, maxlength: '12', 'aria-label': '카테고리 이름', enterkeyhint: 'done' });
      const colors = CATEGORY_COLORS.map((color, i) => h('button', { role: 'radio', 'aria-label': `색 ${i + 1}`, 'aria-checked': String(color === c.color), style: `--c:${color}`, onclick: () => {
        el.style.setProperty('--c', color);
        colors.forEach((b, n) => b.setAttribute('aria-checked', String(n === i)));
        update(c.id, { color });
      } }));
      const fold = h('div', { class: 'hb-fold' }, h('div', {}, input, h('div', { class: 'hb-colors' }, h('div', { role: 'radiogroup', 'aria-label': '색' }, ...colors), h('button', { class: 'hb-remove', onclick: () => remove() }, '지우기'))));
      const el = h('div', { class: 'hb-cat', style: `--c:${c.color}` }, h('div', { class: 'hb-cat-head' }, name, h('small', {}, `${count}권`), grip), fold);
      fold.inert = true;
      row.set(el, c.id);

      const toggle = () => {
        const on = !fold.classList.contains('open');
        for (const other of list.children) { const f = other.lastElementChild as HTMLElement; f.classList.remove('open'); f.inert = true; other.querySelector('.hb-cat-name')!.setAttribute('aria-expanded', 'false'); }
        if (on) { fold.classList.add('open'); fold.inert = false; name.setAttribute('aria-expanded', 'true'); }
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
      input.addEventListener('change', () => {
        const typed = input.value.trim(), now = name.textContent!;
        if (typed && typed !== now) {
          if (shelf().cats.some((x) => x.id !== c.id && x.name === typed)) sameName();
          else { name.textContent = typed; grip.setAttribute('aria-label', `${typed} 순서 바꾸기`); update(c.id, { name: typed }); }
        }
        input.value = name.textContent!;
      });
      const remove = () => {
        const { cats } = shelf(), i = cats.findIndex((x) => x.id === c.id), gone = cats[i];
        if (!gone) return;
        home.change({ cats: cats.filter((x) => x !== gone) }); // 책에 적힌 번호는 그대로 둬서, 되돌리면 책도 돌아온다
        void grow(el, true).then(() => { row.delete(el); el.remove(); });
        toast(`「${gone.name}」을 지웠어요. 책은 그대로 있어요.`, true, { label: '되돌리기', run: () => {
          const now = shelf().cats;
          home.change({ cats: [...now.slice(0, i), gone, ...now.slice(i)] });
          const back = make(gone);
          list.insertBefore(back, list.children[i] ?? null);
          void grow(back);
        } });
      };

      // 끌어서 순서 바꾸기. 키보드는 위아래 화살표
      let from: number | null = null;
      const keep = () => { const { cats } = shelf(); home.change({ cats: [...list.children].flatMap((e) => cats.find((x) => x.id === row.get(e as HTMLElement)) ?? []) }); };
      grip.addEventListener('pointerdown', (e) => { if (e.button) return; from = e.clientY; grip.setPointerCapture(e.pointerId); el.classList.add('grabbed'); });
      grip.addEventListener('pointermove', (e) => {
        if (from === null) return;
        let d = e.clientY - from;
        const up = el.previousElementSibling as HTMLElement | null, down = el.nextElementSibling as HTMLElement | null;
        const to = down && d > down.offsetHeight * 0.6 ? down.nextElementSibling : up && d < -up.offsetHeight * 0.6 ? up : undefined;
        if (to !== undefined) { const top = el.offsetTop; slide(() => list.insertBefore(el, to), el); from += el.offsetTop - top; d = e.clientY - from; }
        el.style.transform = `translateY(${d}px)`;
      });
      const drop = () => { if (from === null) return; from = null; el.style.transform = ''; el.classList.remove('grabbed'); keep(); };
      grip.addEventListener('pointerup', drop);
      grip.addEventListener('pointercancel', drop);
      grip.addEventListener('keydown', (e) => {
        const to = e.key === 'ArrowUp' ? el.previousElementSibling : e.key === 'ArrowDown' && el.nextElementSibling ? el.nextElementSibling.nextElementSibling : undefined;
        if (to === undefined || (e.key === 'ArrowUp' && !to)) return;
        e.preventDefault();
        slide(() => list.insertBefore(el, to));
        grip.focus();
        keep();
      });
      return el;
    }

    list.append(...shelf().cats.map(make));
    const input = h('input', { type: 'text', maxlength: '12', 'aria-label': '새 카테고리 이름', placeholder: '새 카테고리', enterkeyhint: 'done' });
    const add = h('button', { onclick: () => {
      const typed = input.value.trim(), { cats } = shelf();
      if (!typed) return;
      if (cats.some((c) => c.name === typed)) return sameName();
      const c = { id: newCategoryId(), name: typed, color: CATEGORY_COLORS[cats.length % CATEGORY_COLORS.length]! };
      home.change({ cats: [...cats, c] });
      const el = make(c);
      list.append(el);
      void grow(el);
      input.value = '';
      add.disabled = true;
    } }, '넣기');
    add.disabled = true;
    input.addEventListener('input', () => { add.disabled = !input.value.trim(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) add.click(); });
    return [list, h('div', { class: 'hb-new' }, input, add), h('p', { class: 'muted' }, '책은 책장에서 길게 눌러 카테고리에 넣어요.')];
  }, 'hb-sheet');
}
