// 읽기 화면: 좌우를 누르면 넘기고, 가운데를 누르면 단추가 숨고, 문장을 길게 누르면 색·메모·고치기.
// 펜을 들면 넘기기 대신 문지른 낱말에 표시한다.
// 화면 크기가 바뀌면(돌리기·화면 나누기) 쪽을 다시 나누고 읽던 문장으로 돌아간다.
import { pageOfBlock, sentenceAt } from '../domain/book';
import { formatCost, sumUsd } from '../domain/cost';
import { pieces } from '../domain/edit';
import { allPens, paintRange, storePens } from '../domain/pens';
import { FONTS, fontScale, HEADS, PAPERS, PATTERNS, POINTS, sentenceParts, splitSections, toc, type ReaderLook } from '../domain/reading';
import type { Doc, Gap, MarkColor, Pen } from '../domain/types';
import { verify } from '../domain/verify';
import type { MarkChange } from '../store/db';
import { firstReading, krwPerUsd, readerLook } from '../store/settings';
import { h } from './dom';
import { openEditSheet, openEditsSheet, openPhotoSheet, type EditActions } from './edit';
import { openGapSheet, pageNames, unread, type GapActions } from './gaps';
import { icon } from './icons';
import { COLORS, paintSentence, penBar, penTool, wordAt, type Hit } from './penbar';
import { openSheet, sheetItem } from './sheet';
import { openMemoSheet, openReview, openSearchSheet } from './study';
import { clearToast, toastError } from './toast';
import { verifyBox } from './verifyBox';

type Block = Doc['blocks'][number];

export interface ReaderActions extends GapActions, EditActions {
  screen: (...children: Node[]) => void;
  backButton: HTMLElement;
  mark: (at: string, change: MarkChange) => Promise<void>;
  /** 여러 문장에 한꺼번에 */
  marks: (changes: ({ at: string } & MarkChange)[]) => Promise<void>;
  /** 이 책의 꾸민 모양 기억 */
  look: (look: ReaderLook) => void;
  /** 편집 화면. from~to: 지금 읽는 장, block: 지금 읽는 칸 */
  openEditor: (from: number, to: number, block: string) => void;
  /** 읽던 곳과 읽은 정도(0~1) 기억 */
  place: (at: string, progress: number) => void;
  /** 다시 읽을 때 돈이 드나 */
  paid: boolean;
  /** 쪽 더 넣기. block: 지금 읽는 칸 */
  addPages: (block: string) => void;
  dropPhotos: () => void;
  decorate: () => void;
  cover: () => void;
  remove: () => void;
}

/** 이 폭부터, 가로로 놓였을 때 책처럼 두 쪽을 편다 (태블릿 가로) */
const TWO_PAGES = 840;

/** 읽기 화면에 보이는 글자 전부 (원문 대조용). 해설·그림은 빼고, 직접 고친 곳은 고치기 전 글자로 견준다 */
function readerText(doc: Doc): string {
  return doc.asRead.map((b) => renderBlock(b).textContent ?? '').join('\n');
}

function sentences(text: string, block: string): (Node | string)[] {
  return sentenceParts(text).flatMap((part, i) => {
    const body = part.trimStart();
    return [part.slice(0, part.length - body.length), h('span', { class: 's', 'data-s': `${block}:${i}` }, body)];
  });
}

function renderBlock(b: Block): HTMLElement {
  const id = { 'data-b': b.id, ...(b.mine ? { class: 'mine' } : {}) };
  switch (b.kind) {
    case 'heading': return h(b.level === 1 ? 'h2' : b.level === 2 ? 'h3' : 'h4', id, h('span', { 'data-s': `${b.id}:0` }, b.text));
    case 'paragraph': return h('p', id, ...sentences(b.text, b.id));
    case 'note': return h('div', { ...id, class: b.mine ? 'r-note mine' : 'r-note' }, b.title ? h('b', {}, b.title) : null, h('p', {}, ...sentences(b.text, b.id)));
    case 'code': return h('pre', id, h('span', { 'data-s': `${b.id}:0` }, b.text));
    case 'math': return h('p', { ...id, class: 'r-math' }, h('span', { 'data-s': `${b.id}:0` }, b.text));
    case 'figure': return h('p', { ...id, class: b.image ? 'r-image' : 'r-figure' }, h('span', { 'data-s': `${b.id}:0` }, b.caption));
  }
}

export function showReader(initial: Doc, act: ReaderActions): void {
  let doc = initial;
  const sections = splitSections(doc);
  const contents = toc(doc);
  const order = new Map(doc.blocks.map((b, i) => [b.id, i]));
  /** "칸 번호:문장 순서" → 지금 몇 번째 칸인지 */
  const blockOf = (at: string) => order.get(at.split(':')[0]!) ?? 0;
  const start = (block: number) => `${doc.blocks[block]?.id ?? ''}:0`;
  let look: ReaderLook = { ...readerLook(), ...doc.look };
  let section = 0, page = 0, pages = 1, step = 1;
  let place = doc.place ?? start(0);
  let urls: string[] = [];

  const flow = h('div', { class: 'flow' });
  const view = h('div', { class: 'view' }, flow);
  const stage = h('div', { class: 'stage', tabindex: '0', role: 'region', 'aria-label': '본문. 좌우 화살표로 넘기고 엔터로 메뉴 열기' }, view);
  const count = h('span', { 'data-testid': 'page-count' });
  const slider = h('input', { type: 'range', min: '1', 'aria-label': '쪽 이동' });
  const pop = h('div', { class: 'r-pop', role: 'group', 'aria-label': '형광펜' });
  pop.hidden = true;
  const top = h('div', { class: 'r-bar r-top' }, act.backButton, h('b', {}, doc.title), h('button', { class: 'r-drop', onclick: () => setPen(false) }, '펜 놓기'), h('button', { class: 'icon-btn', 'aria-label': '더보기', onclick: more }, icon('more')));
  const tool = (name: Parameters<typeof icon>[0], label: string, onclick: () => void) => h('button', { onclick }, icon(name), label);
  const bottom = h('div', { class: 'r-bar r-bottom' }, h('div', { class: 'r-tools' },
    tool('list', '목차', showToc), tool('find', '찾기', () => openSearchSheet(doc, (at) => { jump(at); flash(at); })), tool('pen', '펜', () => setPen(true)),
    tool('edit', '편집', () => { const s = sections[section]!; act.openEditor(s.from, s.to, place.split(':')[0]!); }), tool('look', '꾸미기', showLook)),
    penBar((by) => move(by)));
  let first = firstReading(); // 처음에는 아래 여백에 사용법을 적는다. 글을 가리지 않는 자리다. 한 쪽 넘기면 장 이름으로 바뀐다
  const where = h('span', { class: 'r-mark' });
  const root = h('div', { class: 'reader open', 'data-testid': 'reader' }, stage, h('div', { class: 'r-foot' }, where, count), top, bottom, pop);
  root.classList.toggle('first', first);

  // ---- 그리기 ----
  const gapNote = (g: Gap) => h('p', { class: 'r-gap' }, h('span', {}, `${pageNames(g.pages)}을 아직 읽지 못했어요`),
    h('button', { onclick: () => openGapSheet(unread(doc.gaps), g.pages, act.paid, act) }, '다시 읽기'));

  function draw(index: number) {
    section = index;
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    const s = sections[section]!;
    const gaps = (at: number) => doc.gaps.filter((g) => g.at === at).map(gapNote);
    flow.replaceChildren(...doc.blocks.slice(s.from, s.to).flatMap((b, k) => {
      const el = renderBlock(b);
      if (b.kind === 'figure' && b.image) {
        const url = URL.createObjectURL(b.image);
        urls.push(url);
        const img = h('img', { src: url, alt: '책 속 그림' });
        img.addEventListener('load', () => layout());
        el.append(img);
      }
      const notes = doc.notes.filter((x) => x.after === b.id);
      if (notes.length) el.append(h('button', { class: 'r-why', onclick: () => openSheet('쉽게 풀어보기 (원문 아님)', () => notes.map((n) => h('p', {}, n.text)), 'reading') }, '풀이'));
      return [...gaps(s.from + k), el];
    }), ...(s.to === doc.blocks.length ? gaps(s.to) : []));
    paintMarks();
  }

  function paintMarks() {
    flow.querySelectorAll<HTMLElement>('.s').forEach((el) => paintSentence(el, doc.marks[el.dataset.s!], doc.pens[el.dataset.s!]));
    flow.querySelectorAll('.r-memo').forEach((b) => b.remove());
    flow.querySelectorAll<HTMLElement>('.s').forEach((el) => {
      const at = el.dataset.s!;
      if (doc.memos[at]) el.after(h('button', { class: 'r-why r-memo', onclick: () => editMemo(at) }, '메모'));
    });
  }

  // ---- 쪽 나누기 ----
  function layout() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W || !H) return;
    const two = W >= TWO_PAGES && W > H;
    const gap = two ? 72 : 40;
    const room = W - (W >= 600 ? 96 : 56);
    // 한 줄이 너무 길면 다음 줄을 찾기 어려워서 약 34글자까지만 넓힌다
    const column = Math.floor(Math.min(look.size * 34, two ? (room - gap) / 2 : room));
    view.style.width = `${two ? column * 2 + gap : column}px`;
    flow.style.columnWidth = `${column}px`;
    flow.style.columnGap = `${gap}px`;
    root.style.setProperty('--view-height', `${view.clientHeight}px`);
    root.classList.toggle('two', two);
    const columns = Math.max(1, Math.round((flow.scrollWidth + gap) / (column + gap)));
    pages = Math.ceil(columns / (two ? 2 : 1));
    step = (column + gap) * (two ? 2 : 1);
    turn(pageOf(place), false);
  }

  function find(at: string): Element | null {
    return flow.querySelector(`[data-s="${CSS.escape(at)}"]`) ?? flow.querySelector(`[data-b="${CSS.escape(at.split(':')[0]!)}"]`);
  }
  const leftOf = (el: Element) => (el.getClientRects()[0]?.left ?? 0) - flow.getBoundingClientRect().left;
  function pageOf(at: string): number {
    const el = find(at);
    return el ? Math.floor((leftOf(el) + 2) / step) : 0;
  }

  // 읽은 정도는 글자 수로 센다. 쪽 수는 글자 크기에 따라 달라진다
  const before: number[] = [];
  let letters = 0;
  for (const b of doc.blocks) { before.push(letters); letters += 'text' in b ? b.text.length : 0; }
  const remember = () => {
    const end = section === sections.length - 1 && page === pages - 1;
    act.place(place, end ? 1 : letters ? before[blockOf(place)]! / letters : 0);
  };

  /** 쪽 넘기기. keep: 지금 쪽의 첫 문장을 읽던 곳으로 기억 */
  function turn(to: number, keep = true) {
    page = Math.max(0, Math.min(pages - 1, to));
    flow.style.transform = `translateX(-${page * step}px)`;
    view.scrollLeft = 0;
    pop.hidden = true;
    count.textContent = `${page + 1} / ${pages}`;
    slider.max = String(pages);
    slider.value = String(page + 1);
    slider.disabled = pages < 2;
    const title = sections[section]!.title;
    where.textContent = root.classList.contains('pen') ? '글자 위를 문지르면 표시돼요' : first ? '좌우 넘기기 · 가운데 글만 보기 · 길게 눌러 메모' : title;
    root.classList.toggle('first', first);
    if (!keep) return;
    const all = [...flow.querySelectorAll<HTMLElement>('[data-s]')];
    // 이 쪽에서 시작하는 첫 문장. 없으면(긴 문장이 이어지는 쪽) 바로 앞 문장
    const here = all.find((el) => leftOf(el) + 2 >= page * step) ?? all[all.length - 1];
    if (here) { place = here.dataset.s!; remember(); }
  }

  function move(by: 1 | -1) {
    first = false;
    if (page + by >= 0 && page + by < pages) return turn(page + by);
    const next = section + by;
    if (next < 0 || next >= sections.length) return;
    draw(next);
    place = start(sections[next]!.from);
    layout();
    turn(by > 0 ? 0 : pages - 1);
  }

  function jump(at: string) {
    const block = blockOf(at);
    draw(Math.max(0, sections.findIndex((s) => block >= s.from && block < s.to)));
    place = at;
    layout();
    remember();
  }

  /** 찾은 문장을 잠깐 짚어 준다 */
  function flash(at: string) {
    const el = find(at);
    el?.classList.add('flash');
    setTimeout(() => el?.classList.remove('flash'), 2500);
  }

  // ---- 누르기 ----
  let timer = 0, held = false, startX = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (root.classList.contains('pen')) return startStroke(e);
    held = false;
    startX = e.clientX;
    clearTimeout(timer);
    const s = (e.target as Element).closest<HTMLElement>('[data-s]');
    if (s) timer = window.setTimeout(() => { held = true; showPens(s, e.clientX); }, 450);
  });
  stage.addEventListener('pointermove', (e) => { if (stroke) return moveStroke(e); if (Math.abs(e.clientX - startX) > 10) clearTimeout(timer); });
  stage.addEventListener('pointercancel', () => { clearTimeout(timer); dropStroke(); });
  stage.addEventListener('pointerup', (e) => {
    clearTimeout(timer);
    if (root.classList.contains('pen')) return endStroke();
    const moved = e.clientX - startX;
    if (!held && Math.abs(moved) > 40) { held = true; move(moved < 0 ? 1 : -1); }
  });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('click', (e) => {
    if (root.classList.contains('pen')) return;
    if (held) { held = false; return; }
    if ((e.target as Element).closest('.r-why, .r-gap button')) return;
    if (!pop.hidden) { pop.hidden = true; return; }
    const x = e.clientX / root.clientWidth;
    if (x > 0.68) move(1);
    else if (x < 0.32) move(-1);
    else root.classList.toggle('open');
  });
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); move(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); move(-1); }
    if (e.key === 'Enter') root.classList.toggle('open');
  });
  slider.addEventListener('input', () => turn(Number(slider.value) - 1));

  // ---- 펜 ----
  function setPen(on: boolean) {
    pop.hidden = true;
    root.classList.toggle('pen', on);
    layout(); // 펜 판만큼 글 자리가 줄어든다
    stage.focus({ preventScroll: true });
  }
  type Penned = { at: string; text: string; all: Pen[] };
  const pensOf = (at: string, text: string) => allPens(text, doc.marks[at], doc.pens[at]);
  /** 화면과 doc에만 반영한다 */
  function putPens(list: Penned[]) {
    const marks = { ...doc.marks }, pens = { ...doc.pens };
    for (const { at, text, all } of list) {
      const s = storePens(text, all);
      if (s.color) marks[at] = s.color; else delete marks[at];
      if (s.pens.length) pens[at] = s.pens; else delete pens[at];
      const el = flow.querySelector<HTMLElement>(`.s[data-s="${CSS.escape(at)}"]`);
      if (el) paintSentence(el, marks[at], pens[at]);
    }
    doc = { ...doc, marks, pens };
  }
  /** 저장하지 못했으면 화면도 되돌린다. 칠해진 채로 두면 저장된 줄 안다 */
  async function savePens(now: Penned[], before: Penned[]) {
    clearToast();
    putPens(now);
    if ([...now, ...before].some((x) => x.all.some((p) => p.kind === 'star'))) layout(); // 별표만큼 줄이 밀릴 수 있다
    try { await act.marks(now.map(({ at, text, all }) => ({ at, text, ...storePens(text, all) }))); } catch (e) { putPens(before); toastError(e); }
  }

  /** 문지르는 중. shown: 지금 미리 칠해 둔 문장, before: 그 문장들의 원래 표시 */
  let stroke: { from: Hit; order: HTMLElement[]; before: Map<string, Penned>; shown: Penned[] } | null = null;
  function startStroke(e: PointerEvent) {
    if (e.button || stroke) return;
    const from = wordAt(flow, e.clientX, e.clientY);
    if (!from) return;
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ }
    stroke = { from, order: [...flow.querySelectorAll<HTMLElement>('.s')], before: new Map(), shown: [] };
    paintTo(from);
  }
  function moveStroke(e: PointerEvent) {
    const to = wordAt(flow, e.clientX, e.clientY);
    if (to) paintTo(to);
  }
  function paintTo(to: Hit) {
    if (!stroke) return;
    const { order, before } = stroke, i = order.indexOf(stroke.from.el), k = order.indexOf(to.el);
    const [a, b] = i < k || (i === k && stroke.from.from <= to.from) ? [stroke.from, to] : [to, stroke.from];
    const tool = penTool();
    const now = order.slice(Math.min(i, k), Math.max(i, k) + 1).map((el, n): Penned => {
      const at = el.dataset.s!, text = el.textContent ?? '';
      if (!before.has(at)) before.set(at, { at, text, all: pensOf(at, text) });
      const old = before.get(at)!.all;
      if (tool?.kind === 'star' && n) return { at, text, all: old };
      return { at, text, all: paintRange(text, old, { from: el === a.el ? a.from : 0, to: el === b.el ? b.to : text.length }, tool) };
    });
    const still = new Set(now.map((x) => x.at));
    putPens([...stroke.shown.filter((x) => !still.has(x.at)).map((x) => before.get(x.at)!), ...now]);
    stroke.shown = now;
  }
  function endStroke() {
    if (!stroke) return;
    const { before, shown } = stroke;
    stroke = null;
    void savePens(shown, shown.map((x) => before.get(x.at)!));
  }
  function dropStroke() {
    if (stroke) putPens(stroke.shown.map((x) => stroke!.before.get(x.at)!));
    stroke = null;
  }

  function showPens(s: HTMLElement, x: number) {
    const key = s.dataset.s!, [id, nth] = key.split(':') as [string, string];
    const block = doc.blocks[blockOf(key)], piece = block && pieces(block)[Number(nth)]?.trim();
    if (!piece) return; // 그림에는 고칠 글자가 없다
    const pens = s.classList.contains('s') ? COLORS : []; // 제목·코드는 고치기만
    /** 문장 전체를 칠하거나, 이 문장의 표시를 모두 지운다 */
    const set = (color: MarkColor | null) => {
      const old = pensOf(key, piece);
      pop.hidden = true;
      stage.focus({ preventScroll: true }); // 누른 버튼이 사라져서, 돌려놓지 않으면 화살표 키가 듣지 않는다
      return savePens([{ at: key, text: piece, all: color ? paintRange(piece, old, { from: 0, to: piece.length }, { kind: 'hl', color }) : [] }], [{ at: key, text: piece, all: old }]);
    };
    pop.replaceChildren(
      ...pens.map((m) => h('button', { 'aria-label': `${m.name} 형광펜`, onclick: () => void set(m.id) }, h('i', { 'data-pen': m.id }))),
      ...(doc.marks[key] || doc.pens[key] ? [h('button', { onclick: () => void set(null) }, '지움')] : []),
      pens.length ? h('button', { class: 'fix', onclick: () => { pop.hidden = true; editMemo(key); } }, '메모') : '',
      h('button', { class: 'fix', onclick: () => { pop.hidden = true; openEditSheet(doc, id, Number(nth), piece, placeWithout(id, piece), act); } }, '고치기'));
    pop.hidden = false;
    const visible = [...s.getClientRects()].filter((r) => r.right > 0 && r.left < root.clientWidth);
    const above = Math.min(...visible.map((r) => r.top)) - pop.offsetHeight - 8, below = Math.max(...visible.map((r) => r.bottom)) + 8;
    pop.style.top = `${above > 8 ? above : Math.min(below, root.clientHeight - pop.offsetHeight - 8)}px`;
    pop.style.left = `${Math.max(8, Math.min(root.clientWidth - pop.offsetWidth - 8, x - pop.offsetWidth / 2))}px`;
  }

  function editMemo(at: string) {
    const text = sentenceAt(doc.blocks[blockOf(at)], Number(at.split(':')[1])) ?? '';
    const put = (memo: string | null) => {
      const memos = { ...doc.memos };
      if (memo) memos[at] = memo; else delete memos[at];
      doc = { ...doc, memos };
      paintMarks();
      layout(); // 「메모」 단추만큼 줄이 밀릴 수 있다
    };
    const old = doc.memos[at] ?? null;
    openMemoSheet(text, old ?? '', async (memo) => {
      clearToast();
      put(memo);
      try { await act.mark(at, { memo, text }); } catch (e) { put(old); toastError(e); }
    });
  }

  /** 고친 뒤 돌아올 곳. 칸이 통째로 빠질 수 있으면 옆 칸으로 */
  function placeWithout(id: string, piece: string): string {
    const i = blockOf(place), b = doc.blocks[i];
    if (b?.id !== id || !('text' in b) || b.text.trim() !== piece) return place;
    return start(i + 1 < doc.blocks.length ? i + 1 : Math.max(0, i - 1));
  }

  // ---- 판 ----
  function showToc() {
    openSheet('목차', (close) => [
      pages > 1 ? h('label', { class: 'look-row' }, '쪽 이동', slider) : null,
      ...(contents.length
        ? contents.map((t) => { const b = sheetItem(t.title, () => { close(); jump(start(t.block)); }); b.dataset.level = String(t.level); return b; })
        : [h('p', {}, '이 책에서는 제목을 찾지 못했어요.')])], 'reading');
  }

  /** 형광펜과 메모를 책 순서대로 */
  function showMarks() {
    const sentence = (k: string) => Number(k.split(':')[1]);
    const items = [...new Set([doc.marks, doc.pens, doc.memos].flatMap((x) => Object.keys(x)))]
      .filter((k) => order.has(k.split(':')[0]!))
      .sort((a, b) => blockOf(a) - blockOf(b) || sentence(a) - sentence(b))
      .flatMap((at) => { const text = sentenceAt(doc.blocks[blockOf(at)], sentence(at)); return text ? [{ at, text, penned: !!(doc.marks[at] || doc.pens[at]), memo: doc.memos[at] }] : []; });
    const colored = items.filter((x) => x.penned);
    const shown = (x: { at: string; text: string }) => { const s = h('span', { class: 's' }, x.text); paintSentence(s, doc.marks[x.at], doc.pens[x.at]); return s; };
    openSheet('내 표시', (close) => items.length ? [
      colored.length ? h('button', { class: 'wide primary', onclick: () => { close(); openReview(colored); } }, `칠한 문장으로 복습 (${colored.length})`) : null,
      ...items.map((x) => sheetItem(h('span', {}, shown(x), x.memo ? h('span', { class: 'memo-line' }, x.memo) : null), () => { close(); jump(x.at); })),
    ] : [h('p', {}, '아직 표시한 문장이 없어요. 아래 「펜」으로 칠하거나, 문장을 길게 눌러 메모를 달아 보세요.')], 'reading');
  }

  function more() {
    const missing = unread(doc.gaps), here = doc.blocks[blockOf(place)]?.id ?? '', photo = doc.photos.has(pageOfBlock(here));
    const megabytes = [...doc.photos.values()].reduce((n, p) => n + p.photo.size, 0) / 1_000_000;
    openSheet('더보기', (close) => [
      sheetItem('내 표시', () => { close(); showMarks(); }),
      missing.length ? sheetItem(`못 읽은 ${missing.length}쪽`, () => { close(); openGapSheet(missing, missing, act.paid, act); }) : null,
      photo ? sheetItem('이 쪽 사진 보기', () => { close(); openPhotoSheet(doc, here); }) : null,
      doc.edits.length ? sheetItem(`고친 곳 ${doc.edits.length}군데`, () => { close(); openEditsSheet(doc, place, act); }) : null,
      doc.source === 'epub' ? null : sheetItem('쪽 더 넣기', () => { close(); act.addPages(here); }),
      sheetItem('인쇄', () => { close(); act.decorate(); }),
      sheetItem('원문 확인', () => { close(); openSheet('원문 확인', () => [verifyBox(doc, doc.originalText === undefined ? { ok: true, sentences: 0 } : verify(doc.originalText, readerText(doc))),
        doc.edits.length ? h('p', { class: 'muted' }, `직접 고친 ${doc.edits.length}군데는 고치기 전 글자로 견줬어요.`) : null,
        doc.trimmed.length ? h('details', { 'data-testid': 'trimmed' }, h('summary', {}, `쪽마다 반복되는 줄 ${doc.trimmed.length}개를 뺐어요`), ...[...new Set(doc.trimmed)].map((t) => h('div', { class: 'muted' }, t))) : null,
        doc.usage.length ? h('p', { 'data-testid': 'doc-cost' }, `이 책을 읽는 데 쓴 비용: ${formatCost(sumUsd(doc.usage), krwPerUsd())}`) : null], 'reading'); }),
      sheetItem(doc.cover ? '표지 바꾸기' : '표지 만들기', () => { close(); act.cover(); }),
      doc.photos.size ? sheetItem(`교재 사진 지우기 (${megabytes < 0.1 ? '0.1MB 이하' : megabytes.toFixed(1) + 'MB'})`, () => { close(); act.dropPhotos(); }) : null,
      sheetItem('책 지우기', () => { close(); act.remove(); }),
    ], 'reading');
  }

  function showLook() {
    const set = (next: Partial<ReaderLook>) => { look = { ...look, ...next }; act.look(look); applyLook(); layout(); };
    const range = (label: string, min: number, max: number, stepBy: number, value: number, on: (v: number) => void) => {
      const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(stepBy), 'aria-label': label });
      input.value = String(value);
      input.addEventListener('input', () => on(Number(input.value)));
      return h('label', { class: 'look-row' }, label, input);
    };
    const choice = <T extends string>(label: string, items: readonly { id: T; name: string; style?: string }[], now: T, on: (id: T) => void) => {
      const group = h('div', { class: 'look-choice', role: 'radiogroup', 'aria-label': label });
      group.append(...items.map((it) => {
        const b = h('button', { role: 'radio', 'aria-checked': String(it.id === now), style: it.style ?? '' }, it.name);
        b.addEventListener('click', () => { [...group.children].forEach((x) => x.setAttribute('aria-checked', String(x === b))); on(it.id); });
        return b;
      }));
      return h('div', { class: 'look-row' }, label, group);
    };
    const fonts = { label: '글꼴', rows: () => [
      choice('글꼴', FONTS.map((f) => ({ id: f.id, name: f.name, style: `font-family:${f.css}` })), look.font, (font) => set({ font })),
      range('글자 크기', 15, 34, 1, look.size, (size) => set({ size })),
      range('줄 간격', 1.5, 2.4, 0.05, look.line, (line) => set({ line })),
    ] };
    const papers = { label: '종이', rows: () => [
      choice('색', PAPERS.map((p) => ({ id: p.id, name: p.name, style: `background:${p.bg};color:${p.ink}` })), look.paper, (paper) => set({ paper })),
      choice('무늬', PATTERNS, look.pattern, (pattern) => set({ pattern })),
    ] };
    const heads = { label: '제목', rows: () => [
      choice('모양', HEADS, look.head, (head) => set({ head })),
      choice('색', POINTS.map((p) => ({ id: p.id, name: p.name, style: `background:${p.color};color:#fff` })), look.point, (point) => set({ point })),
    ] };
    const body = h('div', { class: 'look-body' });
    const tabs = [fonts, papers, heads].map((t) => {
      const b = h('button', { role: 'tab', onclick: () => open(b, t) }, t.label);
      return { t, b };
    });
    const open = (b: HTMLElement, t: { rows: () => Node[] }) => { tabs.forEach((x) => x.b.setAttribute('aria-selected', String(x.b === b))); body.replaceChildren(...t.rows()); };
    open(tabs[0]!.b, fonts);
    openSheet('꾸미기', () => [h('div', { class: 'look-tabs', role: 'tablist' }, ...tabs.map((x) => x.b)), body], 'reading look');
  }

  function applyLook() {
    const paper = PAPERS.find((p) => p.id === look.paper) ?? PAPERS[0], font = FONTS.find((f) => f.id === look.font) ?? FONTS[0];
    const size = look.size * fontScale(font.id);
    const vars = {
      '--r-bg': paper.bg, '--r-ink': paper.ink, '--r-muted': paper.muted, '--r-size': `${size}px`, '--r-step': `${Math.round(size * look.line)}px`,
      '--r-font': font.css, '--r-point': (POINTS.find((p) => p.id === look.point) ?? POINTS[0]).color,
    };
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    document.documentElement.dataset.paper = paper.id;
    root.dataset.pattern = look.pattern;
    root.dataset.head = look.head;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', paper.bg); // 갤럭시 위쪽 상태 표시줄 색
  }

  applyLook();
  act.screen(root);
  const block = blockOf(place);
  draw(Math.max(0, sections.findIndex((s) => block >= s.from && block < s.to)));
  layout();
  remember(); // 연 때를 남겨 책장 맨 앞에 오게 한다
  const watch = new ResizeObserver(() => { if (root.isConnected) layout(); else { watch.disconnect(); urls.forEach((u) => URL.revokeObjectURL(u)); } });
  watch.observe(root);
  // 글꼴이 늦게 도착하면 줄 길이가 달라진다
  document.fonts.addEventListener('loadingdone', function relayout() { if (root.isConnected) layout(); else document.fonts.removeEventListener('loadingdone', relayout); });
  stage.focus({ preventScroll: true });
}
