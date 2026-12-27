// 인쇄 화면 (F6): 실제 A4와 같은 크기로 쪽을 나눈 뒤 화면에 맞게 줄여서 한 장씩 보여 준다.
// 쪽은 읽기 화면처럼 단 나누기(CSS columns)로 만든다. 인쇄할 때는 단을 풀고 브라우저가 같은 여백으로 종이를 나눈다.
import { fitOnePage, PAPER, PAPER_RANGES, paperLook, squeeze, type PaperLook } from '../domain/paper';
import { getTheme, THEMES, type ThemeId } from '../domain/themes';
import type { Book, Doc } from '../domain/types';
import { plainText } from '../domain/structure';
import { verify } from '../domain/verify';
import { visibleText } from '../domain/watermark';
import { deviceId, owner } from '../store/settings';
import { h } from './dom';
import { pageNames, unread } from './gaps';
import { icon } from './icons';
import { applyTheme, renderBlocks, shownText, watermark } from './render';
import { clearToast, toastError } from './toast';
import { verifyBox } from './verifyBox';

export interface PrintActions {
  screen: (...children: Node[]) => void;
  backButton: (go: () => void) => HTMLElement;
  save: (change: Partial<Pick<Book, 'theme' | 'paper'>>) => Promise<void>;
  back: () => void;
}

const COLUMN_GAP = 40;

export function showPrint(doc: Doc, act: PrintActions): void {
  let look = paperLook(doc.paper);
  let page = 0, pages = 1;
  let saving: Promise<void> = Promise.resolve();

  const text = visibleText(owner(), deviceId(), new Date());
  const article = renderBlocks(doc.blocks, { watermark: text, notes: doc.notes });
  const view = h('div', { class: 'p-view' }, article);
  const paper = h('div', { class: 'paper', 'data-testid': 'paper' }, view, watermark(text));
  const frame = h('div', { class: 'p-frame' }, paper);
  const desk = h('div', { class: 'p-desk' }, frame);
  const pageRule = h('style'); // 인쇄 여백은 CSS 변수로 못 정해서 규칙을 통째로 바꾼다
  const count = h('span', { 'data-testid': 'paper-count', 'aria-live': 'polite' });
  const prev = h('button', { class: 'icon-btn', 'aria-label': '앞 장', onclick: () => turn(page - 1) }, icon('back'));
  const next = h('button', { class: 'icon-btn p-next', 'aria-label': '다음 장', onclick: () => turn(page + 1) }, icon('back'));

  // ---- 그리기 ----
  function measure(l: PaperLook): number {
    for (const [k, v] of Object.entries({ '--side': `${l.side}mm`, '--top': `${l.top}mm`, '--size': `${l.size}pt`, '--gap': `${l.gap / 100}em`, '--line': String(l.line) })) paper.style.setProperty(k, v);
    const width = view.clientWidth;
    return width ? Math.max(1, Math.round((article.scrollWidth + COLUMN_GAP) / (width + COLUMN_GAP))) : 1;
  }
  function layout() {
    pages = measure(look);
    // 바탕색도 @page에 줘야 여백까지 종이 전체에 찍힌다. html에 주면 여백만 하얗게 남는다
    pageRule.textContent = `@page { size:A4; margin:${look.top}mm ${look.side}mm; background:${getTheme(paper.dataset.theme).vars['--t-page']}; }`;
    const scale = Math.max(0.1, Math.min((desk.clientWidth - 32) / paper.offsetWidth, (desk.clientHeight - 24) / paper.offsetHeight));
    frame.style.width = `${paper.offsetWidth * scale}px`;
    frame.style.height = `${paper.offsetHeight * scale}px`;
    paper.style.setProperty('--scale', String(scale));
    turn(page);
  }
  function turn(to: number) {
    page = Math.max(0, Math.min(pages - 1, to));
    article.style.setProperty('--shift', `-${page * (view.clientWidth + COLUMN_GAP)}px`);
    count.textContent = pages === 1 ? '한 장' : `${page + 1} / ${pages}장`;
    prev.disabled = page === 0;
    next.disabled = page === pages - 1;
  }

  // ---- 저장: 앞의 저장이 끝난 다음에 이어서 (순서가 바뀌면 옛 값이 남는다) ----
  function save(change: Parameters<PrintActions['save']>[0]) {
    saving = saving.then(() => act.save(change)).then(clearToast, toastError);
  }

  // ---- 테마 ----
  const themes = THEMES.map((t) => h('button', { role: 'radio', onclick: () => { setTheme(t.id); save({ theme: t.id }); } }, t.name));
  function setTheme(id: ThemeId) {
    applyTheme(paper, id);
    themes.forEach((b, i) => b.setAttribute('aria-checked', String(THEMES[i]!.id === id)));
    if (root.isConnected) layout();
  }

  // ---- 여백·글자 ----
  const note = h('p', { class: 'muted p-note', role: 'status' });
  const rows = PAPER_RANGES.map((r) => {
    const input = h('input', { type: 'range', min: String(r.min), max: String(r.max), step: String(r.step), 'aria-label': r.name });
    const value = h('span', {});
    input.addEventListener('input', () => { look = { ...look, [r.key]: Number(input.value) }; value.textContent = r.show(look[r.key]); note.textContent = ''; soon(); });
    input.addEventListener('change', () => save({ paper: look }));
    return { el: h('label', { class: 'p-row' }, r.name, input, value), draw: () => { input.value = String(look[r.key]); value.textContent = r.show(look[r.key]); } };
  });
  // 끄는 동안에는 화면 한 번에 한 번만 다시 나눈다
  let waiting = 0;
  const soon = () => { if (!waiting) waiting = requestAnimationFrame(() => { waiting = 0; if (root.isConnected) layout(); }); };
  function setLook(l: PaperLook, message: string) {
    look = l;
    rows.forEach((r) => r.draw());
    layout();
    note.textContent = message;
    save({ paper: look });
  }
  function fit() {
    if (pages === 1) { note.textContent = '이미 한 장에 들어가요.'; return; }
    const one = fitOnePage(look, measure);
    if (one) { page = 0; setLook(one, '한 장에 맞췄어요.'); return; }
    const least = measure(squeeze(look, 1));
    layout();
    note.textContent = `글이 길어서 한 장에는 안 들어가요. 읽을 수 있는 만큼 줄여도 ${least}장이에요.`;
  }

  const panel = h('div', { class: 'p-panel' }, ...rows.map((r) => r.el), note,
    h('div', { class: 'p-pair' }, h('button', { onclick: () => setLook({ ...PAPER }, '처음 값으로 돌렸어요.') }, '처음대로'), h('button', { onclick: fit }, '한 장에 맞추기')));
  panel.hidden = true;
  const toggle = h('button', { 'aria-expanded': 'false', onclick: () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); toggle.textContent = panel.hidden ? '여백·글자' : '접기'; } }, '여백·글자');

  // 직접 고친 책은 고친 글과 견준다. 고친 것 자체는 경고할 일이 아니다
  const checked = verify(doc.edits.length ? plainText(doc.blocks) : doc.originalText ?? '', shownText(article));
  const root = h('div', { class: 'print-page', 'data-testid': 'print' }, pageRule,
    h('header', { class: 'no-print' }, act.backButton(() => void saving.then(act.back)), h('h1', {}, '인쇄'), h('div', { class: 'p-count' }, prev, count, next)),
    desk,
    h('div', { class: 'p-foot no-print' },
      doc.originalText !== undefined && !checked.ok ? verifyBox(doc, checked) : null, // 같을 때는 말하지 않는다
      doc.gaps.length ? h('p', { class: 'muted p-note' }, `아직 못 읽은 ${pageNames(unread(doc.gaps))}은 인쇄에서 빠져요.`) : null,
      panel,
      h('div', { class: 'seg', role: 'radiogroup', 'aria-label': '테마' }, ...themes),
      h('div', { class: 'p-pair p-go' }, toggle, h('button', { class: 'primary', onclick: async () => { await document.fonts.ready; print(); } }, '인쇄하기'))));

  rows.forEach((r) => r.draw());
  setTheme(getTheme(doc.theme).id);
  act.screen(root);
  layout();
  article.querySelectorAll('img').forEach((img) => img.addEventListener('load', soon));
  const watch = new ResizeObserver(() => { if (root.isConnected) { if (!matchMedia('print').matches) layout(); } else watch.disconnect(); });
  watch.observe(desk);
  document.fonts.addEventListener('loadingdone', function relayout() { if (root.isConnected) soon(); else document.fonts.removeEventListener('loadingdone', relayout); });
}
