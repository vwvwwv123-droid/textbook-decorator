// 책장: 꾸미는 책장과 카테고리별 보기, 두 손가락으로 줄이기, 길게 누르기, 오른쪽으로 밀기, 자리 옮기기
import { coverColors, defaultCover } from '../domain/cover';
import { arrange, placeGroups, placeShelf, PROP_SPOT, type Layout, type Shelf } from '../domain/shelf';
import type { Book } from '../domain/types';
import { setShelf, shelf, useGesture, usedGestures, type Gesture } from '../store/settings';
import { openBookSheet } from './bookSheet';
import { openCategorySheet } from './categorySheet';
import { renderCover, type CoverScreens } from './cover';
import { h } from './dom';
import { icon } from './icons';
import { setBack } from './nav';
import { openedBook } from './openedBook';
import { openDecoSheet, openViewSheet } from './shelfSheets';
import { propArt } from './stickers';
import { toast } from './toast';

export interface HomeActions {
  open: (id: string) => void;
  review: (id: string) => void;
  /** 저장했으면 true. 책 정보도 함께 바꾼다 */
  patch: (book: Book, change: Partial<Book>) => Promise<boolean>;
  remove: (id: string) => void;
  covers: (id: string) => CoverScreens;
  add: () => void;
  settings: () => void;
}
/** 책장을 다시 그리지 않고 바꾼다. 판을 연 채로도 뒤에서 책이 움직인다 */
export interface HomeView {
  change: (change: Partial<Shelf>) => void;
  layout: () => void;
  redraw: (book: Book) => void;
  reorder: () => void;
}

const LOOSE = '';
const MOVE_MS = 450;
const TIPS: Record<Gesture, string> = { hold: '책을 길게 누르면 제목과 표지를 바꿔요.', swipe: '오른쪽으로 밀면 책이 펼쳐져요.', pinch: '두 손가락을 모으면 책장이 작아져요.' };

export function homeScreen(docs: Book[], act: HomeActions, message: Node | null): HTMLElement {
  let now = shelf(), ordering: string[] | null = null, pinching = false, tidy = 0;
  const stage = h('div', { class: 'shelves still' }), tips = h('p', { class: 'muted hb-tips' });
  const tools = h('div', { class: 'hb-tools' }), title = h('h1', {}, '책꾸');
  const root = h('div', { class: 'hb-home' }, h('header', { class: 'home' }, title, tools), message, stage, tips);
  const books = new Map(docs.map((d) => [d.id, d])), items = new Map<string, HTMLElement>(), labels = new Map<string, HTMLElement>();
  let boards: HTMLElement[] = [];
  const props = h('div', { class: 'hb-props', 'data-id': PROP_SPOT });
  const save = (change: Partial<Shelf>) => { if (!setShelf(change)) toast('책장 설정을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'); now = shelf(); };
  const used = (g: Gesture) => { useGesture(g); drawTips(); };
  const drawTips = () => {
    const left = (Object.keys(TIPS) as Gesture[]).filter((g) => !usedGestures().includes(g) && docs.length >= (g === 'pinch' ? 3 : 1));
    tips.textContent = ordering ? '' : left.map((g) => TIPS[g]).join(' ');
  };

  // ---- 책 ----
  function dress(el: HTMLElement, d: Book) {
    const [bg, , ink] = coverColors(d.cover ?? defaultCover(d.id));
    el.setAttribute('aria-label', `${d.title}, ${d.pages}${d.source === 'epub' ? '장' : '쪽'}`); // 전자책은 화면마다 쪽이 달라져서 장 수로
    el.style.setProperty('--letters', String(Math.max(1, [...d.title].length)));
    el.replaceChildren(
      h('span', { class: 'hb-face', style: `background:${bg};color:${ink}` }, renderCover(d.title, d.id, d.cover), h('span', { class: 'hb-spine', 'aria-hidden': 'true' }, d.title)),
      h('span', { class: 'book-title' }, d.title));
  }
  for (const d of docs) {
    const el = h('button', { class: 'book', 'data-id': d.id });
    dress(el, d);
    gestures(el, {
      busy: () => pinching || !!ordering,
      tap: () => act.open(d.id),
      hold: () => { used('hold'); openBookSheet(d, act, view); },
      swipe: () => { used('swipe'); openedBook(d, { read: () => act.open(d.id), review: () => act.review(d.id) }); },
    });
    items.set(d.id, el);
  }
  items.set(PROP_SPOT, props);

  // ---- 자리 ----
  const width = () => stage.clientWidth || innerWidth;
  function plan(): Layout {
    const order = ordering ?? arrange(docs, now);
    if (now.view === 'shelf') return placeShelf(order, width(), now.small);
    const ids = order.filter((id) => id !== PROP_SPOT), known = new Set(now.cats.map((c) => c.id));
    const loose = ids.filter((id) => !known.has(books.get(id)?.cat ?? LOOSE));
    return placeGroups([...now.cats.map((c) => ({ key: c.id, ids: ids.filter((id) => books.get(id)?.cat === c.id) })), ...(loose.length ? [{ key: LOOSE, ids: loose }] : [])], width(), now.small);
  }
  const put = (el: HTMLElement, x: number, y: number, w: number, tall: number) => Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: tall + 'px' });

  function layout(skip?: HTMLElement) {
    const l = plan(), cat = now.view === 'cat';
    root.classList.toggle('small', now.small);
    root.classList.toggle('by-cat', cat);
    root.classList.toggle('ordering', !!ordering);
    for (const [id, el] of items) {
      const s = l.spots.get(id);
      if (el === props) el.hidden = !now.props.length || cat;
      if (!s || el === skip) continue;
      put(el, s.x, s.y, s.w, s.h);
      el.classList.toggle('spine', s.spine);
      el.classList.toggle('pinned', !!books.get(id)?.pin && now.sort !== 'my');
    }
    while (boards.length < l.boards.length) boards.push(h('i', { class: 'hb-board', 'aria-hidden': 'true' }));
    for (const b of boards.splice(l.boards.length)) b.remove();
    boards.forEach((b, i) => { b.style.top = l.boards[i] + 'px'; if (!b.isConnected) stage.prepend(b); });
    for (const [key, el] of labels) if (!l.labels.some((x) => x.key === key)) { el.remove(); labels.delete(key); }
    for (const { key, y, count } of l.labels) {
      const c = now.cats.find((x) => x.id === key);
      let el = labels.get(key);
      if (!el) { labels.set(key, el = h('h2', { class: 'hb-label' })); stage.append(el); }
      el.replaceChildren(c?.name ?? '나누지 않은 책', h('span', {}, count ? `${count}권` : '아직 책이 없어요'));
      el.style.top = y + 'px';
      el.style.setProperty('--c', c?.color ?? '#aab0b8');
    }
    stage.style.height = l.height + 'px';
    // 움직임이 끝난 뒤 문서의 순서도 보이는 순서로 맞춘다 (화면 읽기, 키보드 이동). 먼저 옮기면 움직임이 끊긴다
    clearTimeout(tidy);
    tidy = window.setTimeout(() => settle(l), stage.classList.contains('still') ? 0 : MOVE_MS);
    drawTips();
  }
  function settle(l: Layout) {
    const at = (el: HTMLElement) => { const key = el.dataset.id; if (key !== undefined) { const s = l.spots.get(key); return s ? [s.y + s.h, s.x] : [1e9, 0]; } const y = l.labels.find((x) => labels.get(x.key) === el)?.y; return [y ?? -1, -1]; };
    const all = [...stage.children] as HTMLElement[], sorted = [...all].sort((a, b) => { const [p, q] = [at(a), at(b)]; return p[0]! - q[0]! || p[1]! - q[1]!; });
    if (all.every((el, i) => el === sorted[i]) || ordering) return;
    const focused = document.activeElement;
    stage.append(...sorted);
    if (focused instanceof HTMLElement && stage.contains(focused)) focused.focus({ preventScroll: true });
  }

  const drawProps = () => props.replaceChildren(...now.props.map(propArt));
  function drawTools() {
    const tool = (name: string, pic: Parameters<typeof icon>[0], onclick: () => void) => h('button', { class: 'icon-btn', 'aria-label': name, onclick }, icon(pic));
    tools.replaceChildren(...(ordering ? [h('button', { class: 'hb-flag on', onclick: endOrder }, '완료')] : [
      ...(docs.length ? [tool('보기와 순서', 'view', () => openViewSheet(view)), now.view === 'cat' ? tool('카테고리 편집', 'tag', () => openCategorySheet(docs, view)) : tool('책장 꾸미기', 'brush', () => openDecoSheet(view)), tool('책 넣기', 'plus', act.add)] : []),
      tool('설정', 'settings', act.settings)]));
    title.textContent = ordering ? '끌어서 옮기기' : '책꾸';
  }

  const view: HomeView = {
    change(change) {
      // 고정 위치를 처음 고르면 지금 보이는 순서에서 시작한다
      if (change.sort === 'my' && now.sort !== 'my') change = { order: arrange(docs, now), ...change };
      save(change);
      document.body.dataset.wall = String(now.wall);
      if (change.props) drawProps();
      drawTools();
      layout();
    },
    layout: () => layout(),
    redraw: (d) => { dress(items.get(d.id)!, d); layout(); },
    reorder() {
      ordering = arrange(docs, now);
      if (now.view !== 'shelf') save({ view: 'shelf' });
      setBack(endOrder);
      drawTools();
      layout();
    },
  };

  // ---- 자리 옮기기 ----
  function endOrder() {
    if (!ordering) return;
    save({ order: ordering });
    ordering = null;
    setBack(null);
    drawTools();
    layout();
  }
  /** 옮기는 것을 to번째에 놓는다 */
  const move = (id: string, to: number, skip?: HTMLElement) => {
    const from = ordering!.indexOf(id);
    if (from === to || to < 0 || to >= ordering!.length) return;
    ordering!.splice(from, 1);
    ordering!.splice(to, 0, id);
    layout(skip);
  };
  props.tabIndex = -1;
  for (const [id, el] of items) {
    let grab: { x: number; y: number } | null = null, last = { x: 0, y: 0 }, frame = 0;
    const follow = () => {
      if (!grab) return;
      // 화면 끝에 닿으면 책장을 밀어 준다
      const edge = last.y < 90 ? -9 : last.y > innerHeight - 70 ? 9 : 0;
      if (edge) scrollBy(0, edge);
      const box = stage.getBoundingClientRect(), x = last.x - box.left, y = last.y - box.top;
      el.style.left = x - grab.x + 'px';
      el.style.top = y - grab.y + 'px';
      let to = -1, near = Infinity;
      ordering!.forEach((o, i) => { const s = plan().spots.get(o)!, d = Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y); if (d < near) { near = d; to = i; } });
      move(id, to, el);
      frame = requestAnimationFrame(follow);
    };
    const drop = () => { if (!grab) return; grab = null; cancelAnimationFrame(frame); el.classList.remove('grabbed'); layout(); };
    el.addEventListener('pointerdown', (e) => {
      if (!ordering || e.button || root.querySelector('.grabbed')) return;
      const r = el.getBoundingClientRect();
      grab = { x: e.clientX - r.left, y: e.clientY - r.top };
      last = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.classList.add('grabbed');
      frame = requestAnimationFrame(follow);
    });
    el.addEventListener('pointermove', (e) => { if (grab) last = { x: e.clientX, y: e.clientY }; });
    for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, drop);
    el.addEventListener('keydown', (e) => {
      const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (ordering && by) { e.preventDefault(); move(id, ordering.indexOf(id) + by); }
    });
  }

  // ---- 두 손가락으로 줄이기 ----
  const zoom = (small: boolean) => { if (now.small === small) return; used('pinch'); view.change({ small }); scrollTo({ top: 0 }); };
  const spread = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
  let start = 0;
  const rest = () => { start = 0; stage.classList.remove('live'); stage.style.transform = ''; };
  root.addEventListener('touchstart', (e) => { if (e.touches.length !== 2 || ordering) return; pinching = true; start = spread(e.touches); stage.classList.add('live'); }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || !pinching) return;
    if (e.cancelable) e.preventDefault();
    if (!start) return;
    const r = spread(e.touches) / start;
    // 손가락을 조금 따라오다가, 충분히 모으거나 벌리면 바뀐다
    stage.style.transform = `scale(${now.small ? Math.min(1.12, Math.max(0.97, r)) : Math.min(1.03, Math.max(0.86, r))})`;
    if (now.small ? r > 1.28 : r < 0.78) { rest(); zoom(!now.small); }
  }, { passive: false });
  for (const end of ['touchend', 'touchcancel'] as const) root.addEventListener(end, (e) => { if (!pinching || e.touches.length) return; rest(); setTimeout(() => { pinching = false; }, 60); });
  // 노트북 터치패드로 모으기, Ctrl+휠
  let turned = 0;
  root.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || ordering) return;
    e.preventDefault();
    turned += e.deltaY;
    if (Math.abs(turned) > 40) { zoom(turned > 0); turned = 0; }
  }, { passive: false });

  if (!docs.length) stage.append(h('button', { class: 'hb-first', 'aria-label': '책 넣기', onclick: act.add }, icon('plus')));
  else stage.append(...arrange(docs, { ...now, props: [] }).map((id) => items.get(id)!), props);
  document.body.dataset.wall = String(now.wall);
  drawProps();
  drawTools();
  drawTips();
  // 화면에 붙은 뒤와 화면 크기가 바뀔 때는 움직임 없이 놓는다
  let wide = 0;
  if (docs.length) new ResizeObserver(() => {
    if (!stage.clientWidth || stage.clientWidth === wide) return;
    wide = stage.clientWidth;
    stage.classList.add('still');
    layout();
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('still')));
  }).observe(stage);
  return root;
}

/** 짧게 누르기, 길게 누르기, 오른쪽으로 밀기 */
function gestures(el: HTMLElement, on: { busy: () => boolean; tap: () => void; hold: () => void; swipe: () => void }) {
  let timer = 0, done = false, down = false, x = 0, y = 0, slid = 0;
  const stop = () => { clearTimeout(timer); el.classList.remove('held'); };
  const fire = () => { stop(); if (done || on.busy()) return; done = true; down = false; el.style.transform = ''; on.hold(); };
  el.addEventListener('pointerdown', (e) => {
    done = false; slid = 0;
    if (e.button || on.busy()) return;
    down = true;
    [x, y] = [e.clientX, e.clientY];
    el.classList.add('held');
    timer = window.setTimeout(fire, 500);
  });
  el.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - x, dy = Math.abs(e.clientY - y);
    if (Math.hypot(dx, dy) > 10) stop();
    if (on.busy()) { down = false; el.style.transform = ''; return; }
    if (slid || (dx > 10 && dx > dy)) {
      if (!slid) { el.setPointerCapture(e.pointerId); done = true; } // 민 다음의 click은 책을 열지 않는다
      slid = Math.max(1, dx);
      el.style.transform = `translateX(${Math.min(80, slid)}px)`;
    }
  });
  const end = (e: PointerEvent) => {
    stop();
    if (!down) return;
    down = false;
    el.style.transform = '';
    if (e.type === 'pointerup' && slid > 45 && !on.busy()) on.swipe();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', stop);
  // 안드로이드의 길게 누르기, 마우스 오른쪽 버튼, 키보드 메뉴 키
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); fire(); });
  el.addEventListener('click', (e) => { const was = done && e.detail > 0; done = false; if (!was && !on.busy()) on.tap(); });
}
