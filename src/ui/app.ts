// 화면: 목록 → 넣기(사진·PDF·전자책) → 쪽마다 읽어 저장 → 보기
import { getEngine } from '../engine';
import { newBundle, pageId, pageOfBlock } from '../domain/book';
import { editPiece, restoreBlock } from '../domain/edit';
import type { Book, Doc } from '../domain/types';
import { formatCost, MODELS, sumUsd, type ModelId } from '../domain/cost';
import type { Draft } from '../input/draft';
import { readEpub } from '../input/epub';
import { readPdf } from '../input/pdf';
import { readPages, type ReadReport } from '../input/readPages';
import { addBook, addPages, changeBlock, deleteBook, deletePhotos, dropPages, getDoc, listBooks, listUsage, pageOrder, patchBook, rewritePages, setMark, setMarks } from '../store/db';
import { keepAwake } from './awake';
import { backupPanel, restoreButton } from './backup';
import { openBookSheet, renderCover, showCoverEditor } from './cover';
import { h } from './dom';
import { openGapSheet, pageNames, unread } from './gaps';
import { icon } from './icons';
import { installBox } from './install';
import { goBack, setBack } from './nav';
import { showEditor } from './editor';
import { showReader } from './reader';
import { showPrint } from './print';
import { openSheet, sheetItem } from './sheet';
import { toast, toastError } from './toast';
import { SHELF_COLORS, shelfLook, type ReaderLook } from '../domain/reading';
import { apiKey, deviceId, engineName, krwPerUsd, model, owner, setApiKey, setEngineName, setKrwPerUsd, setModel, setOwner, setReaderSize, setShelfColor, shelfColor } from '../store/settings';

const app = document.getElementById('app')!;

function screen(...children: (Node | string | null | false | undefined)[]) {
  app.replaceChildren(...children.filter((c): c is Node | string => !!c));
  const home = !!app.querySelector('.shelves'), reading = !!app.querySelector('.reader');
  document.body.classList.toggle('home-page', home);
  if (!reading) document.querySelector('meta[name=theme-color]')?.setAttribute('content', home ? shelfColor() : '#ffffff');
  window.scrollTo(0, 0);
}

function errorBox(msg: string) {
  return h('div', { class: 'error', role: 'alert' }, msg);
}

/** ‹ 버튼. 갤럭시의 뒤로 가기도 같은 곳으로 간다 */
function backButton(go: () => void) {
  setBack(go);
  return h('button', { class: 'icon-btn', 'aria-label': '뒤로', onclick: goBack }, icon('back'));
}

function applyShelfColor(color: string) {
  const look = shelfLook(color);
  for (const [k, v] of Object.entries({ '--home-bg': look.bg, '--home-ink': look.ink, '--home-shelf': look.shelf })) document.documentElement.style.setProperty(k, v);
}

/** 화면 읽어 주는 기능이 말할 읽은 정도 */
const readLabel = (d: Book) => (!d.progress ? '' : d.progress >= 1 ? ', 다 읽음' : `, ${Math.max(1, Math.round(d.progress * 100))}% 읽음`);
/** 쪽수 표시. 전자책은 화면마다 쪽이 달라져서 장 수로 보여 준다 */
const lengthLabel = (d: Book) => (d.source === 'epub' ? `${d.pages}장` : `${d.pages}쪽`);

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---- 목록 ----
export async function showHome(message?: string, good = false) {
  setBack(null);
  applyShelfColor(shelfColor());
  await placeSaved; // 방금 읽던 책의 순서와 읽은 정도가 맞게 보이도록
  let docs: Book[];
  try { docs = await listBooks(); } catch { return showLocked(message); }
  screen(
    h('header', { class: 'home' }, h('h1', {}, '책꾸'), h('button', { class: 'icon-btn', onclick: () => showSettings(), 'aria-label': '설정' }, icon('settings'))),
    message ? (good ? h('div', { class: 'notice', role: 'status' }, message) : errorBox(message)) : null,
    h('div', { class: 'shelves' },
      ...docs.map((d) =>
        holdable(h('button', { class: 'book', 'aria-label': `${d.title}, ${lengthLabel(d)}${readLabel(d)}` }, h('span', { class: 'on-shelf' }, renderCover(d.title, d.id, d.cover)), h('span', { class: 'book-read' }, h('i', { style: `width:${Math.round((d.progress ?? 0) * 100)}%` })), h('span', { class: 'book-title' }, d.title)), () => void openDoc(d.id), () => openBookSheet(d, coverScreens(d.id, () => void showHome()), {
          rename: async (title) => { try { await patchBook(d.id, { title }); } catch (e) { return toastError(e); } void showHome(); },
          remove: () => void removeBook(d.id),
        }))),
      h('button', { class: 'book', 'aria-label': '책 넣기', onclick: addSheet }, h('span', { class: 'on-shelf' }, h('span', { class: 'cover-add' }, icon('plus')))),
    ),
    docs.length === 0 ? h('p', { class: 'empty' }, '아직 넣은 교재가 없어요. 더하기를 눌러 첫 책을 꽂아 보세요.') : null,
    ...(docs.length === 0 ? restoreButton('link', restored) : []),
    docs.length > 0 && !docs.some((d) => d.cover) ? h('p', { class: 'muted' }, '책을 길게 누르면 표지와 제목을 바꿀 수 있어요.') : null,
    installBox(),
  );
}

const restored = (message: string) => void showHome(message, true);

/** 기기 저장소를 못 열었을 때. 빈 화면 대신 이유와 다시 시도를 보여 준다 */
function showLocked(message?: string) {
  screen(
    h('header', { class: 'home' }, h('h1', {}, '책꾸')),
    message ? errorBox(message) : null,
    h('div', { class: 'error', role: 'alert' }, h('b', {}, '책장을 열 수 없어요'),
      h('div', {}, '브라우저가 이 기기의 저장소를 열지 못했어요. 앱을 모두 닫았다가 다시 열어 보세요. 시크릿 창이라면 일반 창에서 열어 주세요.')),
    h('button', { class: 'wide primary', onclick: () => void showHome() }, '다시 시도'),
  );
}

type Pick1 = (props: Record<string, string | boolean>, use: (files: File[]) => void) => HTMLInputElement;
/** 파일 고르는 숨은 칸을 만들어 준다. 고르면 판을 닫는다 */
const picker = (close: () => void): Pick1 => (props, use) => {
  const input = h('input', { type: 'file', class: 'hidden', ...props });
  input.addEventListener('change', () => { const files = [...(input.files ?? [])]; if (files.length) { close(); use(files); } });
  return input;
};
/** 사진 찍기·고르기·PDF. 새 책과 쪽 더 넣기가 함께 쓴다 */
function pageInputs(pick: Pick1, photos: (files: File[]) => void, pdf: (file: File) => void) {
  // 요즘 갤럭시는 사진 고르기 화면에 카메라가 없어서 따로 둔다
  const camera = pick({ accept: 'image/*', capture: 'environment', 'data-testid': 'camera-input' }, photos);
  const album = pick({ accept: 'image/*', multiple: true, 'data-testid': 'photo-input' }, photos);
  const file = pick({ accept: 'application/pdf', 'data-testid': 'pdf-input' }, (f) => pdf(f[0]!));
  return {
    items: [sheetItem('사진 찍기', () => camera.click()), sheetItem('사진 고르기', () => album.click()), sheetItem('PDF 파일', () => file.click())],
    inputs: [camera, album, file],
  };
}
const engineNote = () => h('p', { class: 'muted' }, engineName() === 'claude' ? '사진 읽기: 유료' : '사진 읽기: 무료 · 풀이 없음');

function addSheet() {
  openSheet('책 넣기', (close) => {
    const pick = picker(close), { items, inputs } = pageInputs(pick, (f) => showPhotos(f), (f) => void addPdf(f));
    const epub = pick({ accept: 'application/epub+zip,.epub', 'data-testid': 'epub-input' }, (f) => void addEpub(f[0]!));
    return [
      ...items, sheetItem('EPUB 전자책 파일', () => epub.click()), engineNote(),
      h('p', { class: 'muted' }, '교보문고·예스24처럼 잠금(DRM)이 걸린 전자책은 가져올 수 없어요.'),
      ...inputs, epub,
    ];
  });
}

/** 이미 있는 책에 넣기. here: 지금 읽는 쪽의 순서, 맨 뒤를 읽고 있으면 없음 */
interface Target { doc: Doc; here?: number }

/** 쪽 더 넣기. 지금 읽는 쪽 뒤에도 넣을 수 있다. block: 지금 읽는 칸 */
async function addPagesSheet(doc: Doc, block: string) {
  const { here, last } = await pageOrder(doc.id, pageId(doc.id, Number(pageOfBlock(block)))).catch(() => ({ here: 0, last: 0 }));
  const target: Target = here && here < last ? { doc, here } : { doc };
  openSheet('쪽 더 넣기', (close) => {
    const { items, inputs } = pageInputs(picker(close), (f) => showPhotos(f, target), (f) => void addToBook(target.doc.id, undefined, async (show, signal) => (await readPdf(f, signal, show)).drafts));
    return [...items, h('p', { class: 'muted' }, 'PDF는 책의 맨 뒤에 들어가요.'), engineNote(), ...inputs];
  });
}

// ---- 사진: 순서·방향 확인 ----
/** 제목을 비웠고 글에서도 제목을 못 찾았을 때 */
const dateTitle = () => { const d = new Date(); return `${d.getMonth() + 1}월 ${d.getDate()}일에 넣은 책`; };

function showPhotos(files: File[], target?: Target) {
  let photos = files.map((file) => ({ file, turns: 0, url: URL.createObjectURL(file) }));
  const done = () => photos.forEach((p) => URL.revokeObjectURL(p.url));
  const title = h('input', { class: 'field', placeholder: '비워 두면 책 속 첫 제목', 'aria-label': '제목' });
  const keep = h('input', { type: 'checkbox' });
  keep.checked = target?.doc.keepPhotos !== false;
  const where = h('select', { class: 'field', 'aria-label': '넣을 곳' }, h('option', { value: '' }, '맨 뒤'), target?.here ? h('option', { value: String(target.here) }, `지금 읽는 ${target.here}쪽 뒤`) : '');
  const thumbs = h('div', { class: 'thumbs' });
  const draw = () => thumbs.replaceChildren(...photos.map((p, i) => {
    const img = h('img', { src: p.url, alt: p.file.name, style: `transform:rotate(${p.turns * 90}deg)` });
    const move = (by: number) => { const next = [...photos]; [next[i], next[i + by]] = [next[i + by]!, next[i]!]; photos = next; draw(); };
    const swap = (label: string, by: number) => { const b = h('button', { 'aria-label': `${i + 1}번째 사진을 ${label}`, onclick: () => move(by) }, by < 0 ? '←' : '→'); b.disabled = !photos[i + by]; return b; };
    return h('div', { class: 'thumb' }, img, h('div', { class: 'thumb-order' }, swap('앞으로', -1), h('span', {}, String(i + 1)), swap('뒤로', 1)),
      h('button', { onclick: () => { p.turns = (p.turns + 1) % 4; img.style.transform = `rotate(${p.turns * 90}deg)`; } }, '↻ 돌리기'));
  }));
  draw();
  const start = () => {
    done();
    const drafts = photos.map((p) => ({ photo: p.file, turns: p.turns }));
    if (target) return void addToBook(target.doc.id, where.value ? Number(where.value) : undefined, async () => drafts, keep.checked);
    const typed = title.value.trim();
    void importBook('글자 읽는 중', async () => ({ title: typed || dateTitle(), source: 'photo', pages: drafts.length, drafts }), { keepPhotos: keep.checked, findTitle: !typed });
  };
  screen(
    h('header', {}, backButton(() => { done(); if (target) void openDoc(target.doc.id); else void showHome(); }), h('h1', {}, target ? '쪽 더 넣기' : '사진 확인')),
    target ? (target.here ? h('label', { class: 'field-label' }, '넣을 곳', where) : null) : h('label', { class: 'field-label' }, '제목', title),
    h('p', { class: 'muted' }, '이 순서대로 들어가요. 옆으로 누운 사진은 알아서 세우지만, 거꾸로면 돌려 주세요. 한 쪽씩, 밝은 곳에서 화면 가득 찍으면 글자를 더 잘 읽어요.'),
    thumbs,
    h('label', { class: 'check' }, keep, '글자와 비교할 수 있게 작은 사진을 남겨요'),
    h('button', { class: 'wide primary', onclick: start }, '글자 읽기 시작'),
  );
}

// ---- 넣기: 사진·PDF·전자책이 모두 이 길로 온다 ----
type Show = (ratio: number, text: string) => void;

/** 진행 막대와 취소. 갤럭시 뒤로 가기도 취소다 */
function progressScreen(title: string, work: AbortController): Show {
  const bar = h('progress', { max: '1', value: '0' });
  const label = h('p', { class: 'muted', role: 'status' }, '준비 중');
  const cancel = h('button', { class: 'wide', onclick: () => stop() }, '취소');
  const stop = () => {
    if (work.signal.aborted) return;
    work.abort();
    cancel.disabled = true;
    label.textContent = '멈추는 중. 읽던 쪽이 끝나면 저장하고 멈춰요.';
  };
  setBack(stop);
  screen(h('header', {}, h('h1', {}, title)), h('div', { class: 'card' }, label, bar,
    h('p', { class: 'muted' }, '한 쪽을 읽을 때마다 저장해요.' + (engineName() === 'free' ? ' 사진은 처음 한 번 글자 데이터를 받느라 오래 걸려요.' : ''))), cancel);
  return (ratio, text) => { bar.value = ratio; label.textContent = text; };
}

const addPdf = (file: File) => importBook('PDF 읽는 중', async (show, signal) => ({ ...await readPdf(file, signal, show), title: file.name.replace(/\.pdf$/i, '') }));
const addEpub = (file: File) => importBook('전자책 여는 중', async (show) => {
  show(0.3, '글자 꺼내는 중');
  await new Promise((r) => setTimeout(r, 30)); // 안내 글자가 화면에 먼저 보이게
  const book = await readEpub(file);
  return { ...book, title: book.title || file.name.replace(/\.epub$/i, '') };
});

/** findTitle: 읽은 글의 첫 제목을 책 제목으로 */
async function importBook(title: string, open: (show: Show, signal: AbortSignal) => Promise<Draft>, { keepPhotos = true, findTitle = false } = {}) {
  const work = new AbortController(), show = progressScreen(title, work), sleep = keepAwake();
  try {
    const { drafts, ...info } = await open(show, work.signal);
    if (work.signal.aborted) return showHome();
    const book: Book = { ...info, id: newId(), createdAt: new Date().toISOString(), engine: drafts.some((d) => 'photo' in d) ? engineName() : 'free', ...(keepPhotos ? {} : { keepPhotos }) };
    await addBook(newBundle(book, drafts)); // 한 번에 저장해서, 쪽이 몇 개 빠진 책이 생기지 않는다
    void navigator.storage?.persist?.(); // 저장 공간이 모자라도 브라우저가 책을 지우지 않게 부탁한다
    const report = await read(book.id, work.signal, show);
    const made = await getDoc(book.id);
    if (made?.blocks.length) {
      const first = findTitle && made.blocks.find((b) => b.kind === 'heading');
      if (first) await patchBook(book.id, { title: first.text.slice(0, 40) });
      return void openAfter(book.id, report, work.signal.aborted);
    }
    // 한 쪽도 못 읽었으면 빈 책을 꽂아 두지 않는다
    await deleteBook(book.id);
    showHome(work.signal.aborted ? undefined : report.stopped ?? report.reason ?? '글자를 찾지 못했어요. 사진이 흐리거나 방향이 틀렸을 수 있어요.');
  } catch (e) {
    showHome(e instanceof Error ? e.message : '책을 넣지 못했어요.');
  } finally {
    sleep();
  }
}

/** 이미 있는 책에 쪽 더 넣기 */
async function addToBook(id: string, after: number | undefined, open: (show: Show, signal: AbortSignal) => Promise<Draft['drafts']>, keepPhotos?: boolean) {
  const work = new AbortController(), show = progressScreen('쪽 더 넣는 중', work), sleep = keepAwake();
  try {
    const drafts = await open(show, work.signal);
    if (work.signal.aborted) return void openDoc(id);
    if (keepPhotos !== undefined) await patchBook(id, { keepPhotos });
    await addPages(id, drafts, after);
    const report = await read(id, work.signal, show);
    await openAfter(id, report, work.signal.aborted, `${drafts.length}쪽을 더 넣었어요.`);
  } catch (e) {
    await openDoc(id);
    toastError(e);
  } finally {
    sleep();
  }
}

/** 남은 쪽을 읽는다. 저장하지 못해도 읽은 데까지는 책에 남아 있으므로 던지지 않고 알린다 */
const read = (id: string, signal: AbortSignal, show: Show): Promise<ReadReport> =>
  getDoc(id).then((d) => readPages(id, getEngine(engineName()), signal, show, d?.keepPhotos !== false)).catch((e: unknown) => ({ read: 0, failed: 0, stopped: e instanceof Error ? e.message : '읽지 못했어요.' }));

async function retry(id: string) {
  const work = new AbortController(), show = progressScreen('못 읽은 쪽 읽는 중', work), sleep = keepAwake();
  const report = await read(id, work.signal, show);
  sleep();
  await openAfter(id, report, work.signal.aborted);
}

/** 책을 열고, 빠진 쪽이 있으면 알린다 */
async function openAfter(id: string, report: ReadReport, cancelled: boolean, good?: string) {
  const doc = await openDoc(id), left = unread(doc?.gaps ?? []);
  if (!left.length) { if (good) toast(good, true); return; }
  const why = report.stopped ?? report.reason;
  toast(cancelled ? `멈췄어요. 읽은 쪽은 저장했고, ${pageNames(left)}은 나중에 이어서 읽을 수 있어요.` : `${pageNames(left)}을 읽지 못했어요. 나머지는 저장했어요.${why ? ' ' + why : ''}`, cancelled);
}

// ---- 설정 ----
/** 누르면 펼쳐지는 줄 */
const row = (title: string, short: Node, ...body: (Node | string)[]) =>
  h('details', { class: 'set' }, h('summary', {}, h('b', {}, title), short), h('div', { class: 'set-in' }, ...body));

async function showSettings() {
  const input = (props: Record<string, string>) => h('input', { ...props, class: 'field' });
  // 바꾸는 대로 바로 저장한다. 저장 버튼을 두면 뒤로 갔을 때 고친 것이 말없이 사라진다
  const keep = (saved: boolean) => { if (!saved) toast('설정을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'); };

  // 책장 색
  const own = h('input', { type: 'color', 'aria-label': '책장 색 직접 고르기' });
  own.value = shelfColor();
  const shelf = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': '책장 색' },
    ...SHELF_COLORS.map((c) => h('button', { role: 'radio', 'data-color': c.bg, onclick: () => pickShelf(c.bg) }, h('i', { style: `background:linear-gradient(${c.bg} 72%, ${shelfLook(c.bg).shelf} 72% 84%, ${c.bg} 84%)` }), c.name)));
  const pickShelf = (c: string) => {
    keep(setShelfColor(c));
    applyShelfColor(c);
    own.value = c;
    shelf.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.color === c)));
  };
  own.addEventListener('input', () => pickShelf(own.value));
  shelf.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.color === shelfColor())));

  // 워터마크
  const name = input({ value: owner(), placeholder: '예: 홍길동', 'aria-label': '워터마크 이름' });
  const nameNow = h('span', {});
  const drawName = () => { nameNow.textContent = owner() || '이름 없음'; };
  name.addEventListener('input', () => { keep(setOwner(name.value)); drawName(); });
  drawName();

  // 사진 읽기 (엔진)
  const key = input({ type: 'password', value: apiKey(), placeholder: 'sk-ant-...', 'aria-label': 'Claude API 키', autocomplete: 'off' });
  key.addEventListener('input', () => keep(setApiKey(key.value)));
  const rate = input({ type: 'number', value: String(krwPerUsd()), 'aria-label': '환율', min: '1' });
  rate.addEventListener('input', () => { if (Number(rate.value) > 0) keep(setKrwPerUsd(Number(rate.value))); });
  const modelSel = h('select', { 'aria-label': '모델', class: 'field' },
    ...MODELS.map((m) => { const o = h('option', { value: m.id }, `${m.name} — ${m.note}`); if (m.id === model()) o.selected = true; return o; }));
  modelSel.addEventListener('change', () => keep(setModel(modelSel.value as ModelId)));
  const paid = h('div', {},
    h('label', { class: 'muted' }, '모델', modelSel),
    h('label', { class: 'muted' }, 'Claude API 키', key),
    h('p', { class: 'muted' }, '키는 이 기기에만 저장돼요. 지우려면 칸을 비우세요.'),
    h('label', { class: 'muted' }, '환율 (1달러 = ?원)', rate));
  const free = h('p', { class: 'muted' }, '무료는 가끔 글자를 잘못 읽고, 어려운 곳의 풀이가 없어요.');
  const engineNow = h('span', {});
  const engines = (['free', 'claude'] as const).map((n) => ({ n, b: h('button', { role: 'radio', onclick: () => { keep(setEngineName(n)); drawEngine(); } }, n === 'free' ? '무료' : '유료 (더 정확)') }));
  const drawEngine = () => {
    const now = engineName();
    engines.forEach(({ n, b }) => b.setAttribute('aria-checked', String(n === now)));
    engineNow.textContent = now === 'free' ? '무료' : '유료';
    paid.hidden = now === 'free';
    free.hidden = now !== 'free';
  };
  drawEngine();

  // 책장을 못 열어도 설정은 바꿀 수 있게
  const [docs, usage] = await Promise.all([listBooks().catch(() => []), listUsage().catch(() => [])]);
  const total = sumUsd(usage), pages = usage.length;
  const backup = backupPanel(docs, restored);

  screen(
    h('header', {}, backButton(() => showHome()), h('h1', {}, '설정')),
    row('책장 색', h('i', {}), shelf, h('div', { class: 'own' }, h('label', {}, own, '직접 고르기'))),
    row('백업', backup.short, ...backup.body),
    row('워터마크 설정', nameNow,
      h('p', { class: 'muted' }, '인쇄한 종이에 이름이 흐리게 찍혀요. 비워 두면 「개인 사용」으로 찍혀요. 기기번호 ' + deviceId().slice(0, 6) + '도 함께 찍혀요.'), name),
    row('사진 읽기', engineNow,
      h('div', { class: 'seg', role: 'radiogroup', 'aria-label': '사진 읽기' }, ...engines.map((x) => x.b)), free, paid,
      ...(pages ? [h('p', { 'data-testid': 'total-cost' }, `지금까지 쓴 비용: ${pages}쪽 · ${formatCost(total, krwPerUsd())} · 쪽당 ${formatCost(total / pages, krwPerUsd())}`)] : [])),
    h('p', { class: 'muted' }, '바꾸면 바로 저장돼요.'),
  );
}

// ---- 읽기 ----
const load = (id: string) => getDoc(id).catch((e: unknown) => { toastError(e); return undefined; });

async function removeBook(id: string) {
  if (!confirm('이 책을 지울까요? 형광펜과 메모도 함께 지워져요.')) return;
  try { await deleteBook(id); } catch (e) { return toastError(e); }
  void showHome();
}

async function openDoc(id: string): Promise<Doc | undefined> {
  const doc = await load(id);
  if (!doc) { void showHome('문서를 찾지 못했어요.'); return; }
  const remove = () => void removeBook(id);
  const gaps = {
    retry: () => void retry(id),
    drop: async (pages: string[]) => { try { await dropPages(id, pages); } catch (e) { return toastError(e); } void openDoc(id); },
  };
  if (doc.blocks.length === 0) { showEmpty(doc, gaps, remove); return doc; }
  showReader(doc, {
    screen,
    backButton: backButton(() => showHome()),
    mark: (at, change) => setMark(id, at, change),
    marks: (changes) => setMarks(id, changes),
    look: lookSaver(id),
    openEditor: async (from, to, block) => {
      await lookSaved;
      showEditor(doc, from, to, block, {
        screen, backButton,
        save: (items, scope) => rewritePages(id, items, scope),
        done: async (place) => { if (place) await patchBook(id, { place }).catch(() => {}); void openDoc(id); },
      });
    },
    place: placeSaver(id),
    paid: engineName() === 'claude',
    edit: async (block, piece, text, place) => {
      try {
        await changeBlock(id, block, (page, marks) => (text === null ? restoreBlock(page, marks, block) : editPiece(page, marks, block, piece, text)));
        await patchBook(id, { place });
      } catch (e) { return toastError(e); }
      void openDoc(id);
    },
    addPages: (block) => void addPagesSheet(doc, block),
    dropPhotos: async () => {
      if (!confirm('이 책의 교재 사진을 지울까요? 글은 그대로 남지만, 사진과 비교할 수 없게 돼요.')) return;
      try { await deletePhotos(id); } catch (e) { return toastError(e); }
      await openDoc(id);
      toast('교재 사진을 지웠어요. 글은 그대로예요.', true);
    },
    decorate: () => void openPrint(id),
    cover: () => void editCover(id),
    remove,
    ...gaps,
  });
  return doc;
}

/** 마지막 읽던 곳 저장이 끝났는지 */
let placeSaved: Promise<void> = Promise.resolve();
/** 읽던 곳 저장. 빨리 넘길 때는 마지막 것만 저장한다. 실패해도 읽는 데는 지장이 없어 알리지 않는다 */
function placeSaver(id: string) {
  let next: Pick<Book, 'place' | 'progress'> | null = null, busy = false;
  const save = async () => {
    busy = true;
    while (next) { const now = next; next = null; await patchBook(id, { ...now, readAt: new Date().toISOString() }).catch(() => {}); }
    busy = false;
  };
  return (place: string, progress: number) => {
    next = { place, progress };
    if (!busy) placeSaved = save();
  };
}

/** 꾸민 모양 저장. 막대를 끄는 동안에는 마지막 것만 저장한다 */
let lookSaved: Promise<void> = Promise.resolve();
function lookSaver(id: string) {
  let next: ReaderLook | null = null, busy = false;
  const save = async () => {
    busy = true;
    while (next) { const look = next; next = null; await patchBook(id, { look }).catch(toastError); }
    busy = false;
  };
  return (look: ReaderLook) => {
    next = look;
    setReaderSize(look);
    if (!busy) lookSaved = save();
  };
}

/** 읽은 쪽이 하나도 없는 책 (읽는 중에 앱이 꺼졌을 때) */
function showEmpty(doc: Doc, gaps: { retry: () => void; drop: (pages: string[]) => void }, remove: () => void) {
  const left = unread(doc.gaps);
  screen(
    h('header', {}, backButton(() => showHome()), h('h1', {}, doc.title)),
    h('p', {}, left.length ? '아직 읽은 쪽이 없어요. 사진은 이 기기에 남아 있어요.' : '이 책에는 남은 쪽이 없어요.'),
    left.length ? h('button', { class: 'wide primary', onclick: () => openGapSheet(left, left, engineName() === 'claude', gaps) }, `이어서 읽기 (${left.length}쪽)`) : null,
    h('button', { class: 'wide', onclick: remove }, '책 지우기'),
  );
}

/** 책장의 책: 누르면 열고, 길게 누르면 표지 설정 */
function holdable(book: HTMLElement, open: () => void, hold: () => void) {
  let timer = 0, held = false, x = 0, y = 0;
  const stop = () => { clearTimeout(timer); book.classList.remove('held'); };
  const fire = () => { stop(); if (held) return; held = true; hold(); };
  book.addEventListener('pointerdown', (e) => {
    held = false;
    if (e.button) return;
    [x, y] = [e.clientX, e.clientY];
    book.classList.add('held');
    timer = window.setTimeout(fire, 500);
  });
  book.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) book.addEventListener(end, stop);
  // 안드로이드의 길게 누르기, 마우스 오른쪽 버튼, 키보드 메뉴 키
  book.addEventListener('contextmenu', (e) => { e.preventDefault(); fire(); });
  book.addEventListener('click', () => { const was = held; held = false; if (!was) open(); });
  return book;
}

const coverScreens = (id: string, cancel: () => void) => ({ screen, backButton, save: async (change: Pick<Book, 'title' | 'cover'>) => {
  try { await patchBook(id, change); } catch (e) { return toastError(e); } // 고르던 화면에 그대로 있어서 다시 누를 수 있다
  await showHome();
}, cancel });

async function editCover(id: string) {
  const doc = await load(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  showCoverEditor(doc, coverScreens(id, () => void openDoc(id)));
}

// ---- 인쇄 ----
async function openPrint(id: string) {
  const doc = await load(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  showPrint(doc, { screen, backButton, save: (change) => patchBook(id, change), back: () => void openDoc(id) });
}
