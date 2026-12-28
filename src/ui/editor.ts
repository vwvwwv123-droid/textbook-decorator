// 편집 화면: 지금 읽는 장의 글을 메모장처럼 고친다. 글 넣기, 순서, 모양, 지우기, 되돌리기.
// 저장 단추를 따로 두지 않는다. 「완료」든 뒤로 가기든, 앱이 가려질 때든 고친 것은 저장된다.
import { pageOfBlock } from '../domain/book';
import { canShape, newBlockId, shapeOf, type DraftItem } from '../domain/edit';
import type { Doc, DocBlock, Shape } from '../domain/types';
import { h } from './dom';
import { goBack, setBack } from './nav';
import { clearToast, toast, toastError } from './toast';

export interface EditorActions {
  screen: (...children: Node[]) => void;
  backButton: (go: () => void) => HTMLElement;
  save: (items: Map<string, DraftItem[]>, scope: ReadonlySet<string>) => Promise<void>;
  /** 책으로 돌아가기. place: 돌아갈 문장 */
  done: (place: string) => void;
}
/** b: 책에 있던 칸. 새로 쓴 글에는 없다 */
interface Row extends DraftItem { b?: DocBlock }

const SHAPES: readonly { id: Shape; name: string }[] = [{ id: 'text', name: '본문' }, { id: 'head', name: '제목' }, { id: 'box', name: '상자' }];

export function showEditor(doc: Doc, from: number, to: number, block: string, act: EditorActions): void {
  const blocks = doc.blocks.slice(from, to);
  let rows: Row[] = blocks.map((b) => ({ b, id: b.id, text: 'text' in b ? b.text : '', shape: shapeOf(b) }));
  const pages = [...new Set(blocks.map((b) => pageOfBlock(b.id)))];
  const scope = new Set(rows.map((r) => r.id));
  let cur = Math.max(0, rows.findIndex((r) => r.id === block));
  let past: { rows: Row[]; cur: number }[] = [], typing = false;
  const state = () => JSON.stringify(rows.map(({ id, text, shape }) => [id, text, shape]));
  let saved = state();
  const mine = (r: Row) => !r.b || r.b.mine === true;
  const shapeable = (r: Row) => !r.b || canShape(r.b);

  const list = h('div', { class: 'e-list' });
  const tool = (name: string, on: () => void, cls = '') => {
    const b = h('button', { class: cls, onclick: on }, name);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 글을 쓰던 칸과 키보드를 그대로 둔다
    return b;
  };
  const up = tool('위로', () => move(-1)), down = tool('아래로', () => move(1)), look = tool('모양', reshape), undo = tool('되돌리기', back), del = tool('삭제', remove, 'e-del');
  const root = h('div', { class: 'editor', 'data-testid': 'editor' },
    h('header', {}, act.backButton(() => void finish()), h('h1', {}, '편집'), h('button', { class: 'primary', onclick: goBack }, '완료')),
    list, h('div', { class: 'e-tools', role: 'toolbar', 'aria-label': '편집 도구' }, up, down, look, undo, del));

  // ---- 그리기 ----
  const fit = (t: HTMLTextAreaElement) => { if (!CSS.supports('field-sizing', 'content')) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; } };
  let urls: string[] = [];
  const free = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

  function draw(focus = false) {
    const top = list.scrollTop;
    free();
    const several = pages.length > 1 && doc.source !== 'epub';
    const order = (p: string) => doc.photos.get(p)?.order ?? Number(p);
    list.replaceChildren(...rows.flatMap((r, i) => {
      const page = pageOfBlock(r.id), starts = several && (i === 0 || pageOfBlock(rows[i - 1]!.id) !== page);
      return [starts ? h('p', { class: 'e-page' }, `${order(page)}쪽`) : null, i === 0 ? adder(0) : null, cell(r, i), adder(i + 1)].filter((x) => x !== null);
    }), ...(rows.length ? [] : [adder(0)]));
    list.querySelectorAll('textarea').forEach(fit);
    list.scrollTop = top;
    mark();
    if (focus) list.querySelectorAll<HTMLElement>('.e-cell')[cur]?.querySelector('textarea')?.focus();
  }

  function cell(r: Row, i: number): HTMLElement {
    const choose = () => { if (cur !== i) typing = false; cur = i; mark(); };
    const kind = r.b && !canShape(r.b) ? r.b.kind : r.shape;
    const box = h('div', { class: `e-cell ${kind}${mine(r) ? ' mine' : ''}` });
    box.addEventListener('pointerdown', choose);
    if (mine(r)) box.append(h('span', { class: 'e-mine' }, '내가 쓴 글'));
    if (r.b?.kind === 'note' && r.b.title) box.append(h('b', {}, r.b.title));
    if (r.b?.kind === 'figure') {
      if (r.b.image) { const url = URL.createObjectURL(r.b.image); urls.push(url); box.append(h('img', { src: url, alt: '책 속 그림' })); }
      box.append(h('p', { class: 'muted' }, r.b.caption || '그림'));
      box.tabIndex = 0;
      box.addEventListener('focus', choose);
      return box;
    }
    const input = h('textarea', { rows: '1', 'aria-label': '글 칸', placeholder: '여기에 쓰세요' });
    input.value = r.text;
    input.addEventListener('focus', choose);
    input.addEventListener('input', () => {
      if (!typing) { keep(); typing = true; } // 한 칸에서 이어 쓴 것은 한 번에 되돌린다
      rows[i] = { ...r, text: input.value };
      fit(input);
      mark();
    });
    box.append(input);
    return box;
  }

  function adder(at: number): HTMLElement {
    return h('button', { class: 'e-add', onclick: () => {
      keep();
      typing = false;
      const id = newBlockId(pageOfBlock((rows[at - 1] ?? rows[at])?.id ?? `${pages[0] ?? 1}.`));
      scope.add(id);
      rows.splice(at, 0, { id, text: '', shape: 'text' });
      cur = at;
      draw(true);
    } }, '＋ 여기에 글 넣기');
  }

  /** 고른 칸과 도구를 지금 상태에 맞춘다 */
  function mark() {
    list.querySelectorAll('.e-cell').forEach((c, i) => c.classList.toggle('on', i === cur));
    const r = rows[cur];
    const beside = (by: number) => !!r && !!rows[cur + by] && pageOfBlock(rows[cur + by]!.id) === pageOfBlock(r.id);
    up.disabled = !beside(-1);
    down.disabled = !beside(1);
    look.disabled = !r || !shapeable(r);
    look.textContent = r && shapeable(r) ? `모양: ${SHAPES.find((s) => s.id === r.shape)!.name}` : '모양';
    undo.disabled = !past.length;
    del.disabled = !r;
  }

  // ---- 고치기 ----
  function keep() { past.push({ rows: rows.slice(), cur }); if (past.length > 200) past = past.slice(-200); }
  function change(fn: () => void) { keep(); typing = false; fn(); draw(); }
  function move(by: 1 | -1) { change(() => { const [r] = rows.splice(cur, 1); cur += by; rows.splice(cur, 0, r!); }); show(); }
  function reshape() { change(() => { const r = rows[cur]!; rows[cur] = { ...r, shape: SHAPES[(SHAPES.findIndex((s) => s.id === r.shape) + 1) % SHAPES.length]!.id }; }); }
  function remove() { change(() => { rows.splice(cur, 1); cur = Math.max(0, Math.min(cur, rows.length - 1)); }); }
  function back() { const p = past.pop(); if (!p) return; typing = false; ({ rows, cur } = p); draw(); show(); }
  const show = () => list.querySelectorAll('.e-cell')[cur]?.scrollIntoView({ block: 'nearest' });

  // ---- 저장 ----
  let saving: Promise<void> = Promise.resolve();
  function save(): Promise<void> {
    saving = saving.catch(() => {}).then(async () => {
      const now = state();
      if (now === saved) return;
      const items = new Map<string, DraftItem[]>(pages.map((p) => [p, []]));
      for (const { id, text, shape } of rows) items.get(pageOfBlock(id))!.push({ id, text, shape });
      await act.save(items, new Set(scope));
      saved = now;
    });
    return saving;
  }
  const empty = () => rows.every((r) => r.b?.kind !== 'figure' && !r.text.trim()) && blocks.length === doc.blocks.length;
  const hidden = () => { if (document.hidden && !empty()) save().catch(() => {}); };
  document.addEventListener('visibilitychange', hidden);

  async function finish() {
    clearToast();
    if (empty()) { setBack(() => void finish()); return toast('글을 모두 지울 수는 없어요. 책을 지우려면 책장에서 책을 길게 눌러 주세요.'); }
    try { await save(); } catch (e) { setBack(() => void finish()); return toastError(e); } // 고친 글이 화면에 남아 있어서 다시 누를 수 있다
    document.removeEventListener('visibilitychange', hidden);
    free();
    const left = (r?: Row) => r && (r.b?.kind === 'figure' || r.text.trim());
    const near = rows.slice(cur).find(left) ?? rows.slice(0, cur).reverse().find(left);
    act.done(near ? `${near.id}:0` : '');
  }

  act.screen(root);
  draw();
  list.querySelectorAll('.e-cell')[cur]?.scrollIntoView({ block: 'center' });
}
