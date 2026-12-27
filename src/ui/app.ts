// 화면: 목록 → 넣기(사진·PDF) → 처리 → 보기
import { getEngine } from '../engine';
import type { Doc, Explanation } from '../domain/types';
import type { UsageRecord } from '../domain/cost';
import { formatCost, MODELS, sumUsd, type ModelId } from '../domain/cost';
import { readEpub } from '../input/epub';
import { InputError } from '../input/error';
import { readPdf } from '../input/pdf';
import { rotatedCanvas } from '../input/photo';
import { deleteDoc, getDoc, listDocs, saveDoc } from '../store/db';
import { backupCard, restoreButton } from './backup';
import { openCoverSheet, renderCover, showCoverEditor } from './cover';
import { h } from './dom';
import { icon } from './icons';
import { installBox } from './install';
import { goBack, setBack } from './nav';
import { showReader } from './reader';
import { openSheet, sheetItem } from './sheet';
import { toast, toastError } from './toast';
import { verifyBox } from './verifyBox';
import { renderBlocks, shownText } from './render';
import { SHELF_COLORS, shelfLook } from '../domain/reading';
import { verify } from '../domain/verify';
import { DEFAULT_THEME, THEMES, type ThemeId } from '../domain/themes';
import { visibleText } from '../domain/watermark';
import { apiKey, deviceId, engineName, krwPerUsd, model, owner, setApiKey, setEngineName, setKrwPerUsd, setModel, setOwner, setReadingPlace, setShelfColor, shelfColor } from '../store/settings';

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

/** 쪽수 표시. 전자책은 화면마다 쪽이 달라져서 장 수로 보여 준다 */
const lengthLabel = (d: Doc) => (d.source === 'epub' ? `${d.pages}장` : `${d.pages}쪽`);

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---- 목록 ----
export async function showHome(message?: string, good = false) {
  setBack(null);
  applyShelfColor(shelfColor());
  let docs: Doc[];
  try { docs = await listDocs(); } catch { return showLocked(message); }
  screen(
    h('header', { class: 'home' }, h('h1', {}, '책꾸'), h('button', { class: 'icon-btn', onclick: () => showSettings(), 'aria-label': '설정' }, icon('settings'))),
    message ? (good ? h('div', { class: 'notice', role: 'status' }, message) : errorBox(message)) : null,
    h('div', { class: 'shelves' },
      ...docs.map((d) =>
        holdable(h('button', { class: 'book', 'aria-label': `${d.title}, ${lengthLabel(d)}` }, h('span', { class: 'on-shelf' }, renderCover(d.title, d.id, d.cover)), h('span', { class: 'book-title' }, d.title)), () => void openDoc(d.id), () => openCoverSheet(d, coverScreens(() => void showHome())))),
      h('button', { class: 'book', 'aria-label': '책 넣기', onclick: addSheet }, h('span', { class: 'on-shelf' }, h('span', { class: 'cover-add' }, icon('plus')))),
    ),
    docs.length === 0 ? h('p', { class: 'empty' }, '아직 넣은 교재가 없어요. 더하기를 눌러 첫 책을 꽂아 보세요.') : null,
    ...(docs.length === 0 ? restoreButton('link', restored) : []),
    docs.length > 0 && !docs.some((d) => d.cover) ? h('p', { class: 'muted' }, '책을 길게 누르면 표지를 바꿀 수 있어요.') : null,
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

function addSheet() {
  const engine = getEngine(engineName());
  openSheet('책 넣기', (close) => {
    const pick = (props: Record<string, string | boolean>, use: (files: File[]) => void) => {
      const input = h('input', { type: 'file', class: 'hidden', ...props });
      input.addEventListener('change', () => { const files = [...(input.files ?? [])]; if (files.length) { close(); use(files); } });
      return input;
    };
    // 요즘 갤럭시는 사진 고르기 화면에 카메라가 없어서 따로 둔다
    const camera = pick({ accept: 'image/*', capture: 'environment', 'data-testid': 'camera-input' }, showPhotos);
    const photos = pick({ accept: 'image/*', multiple: true, 'data-testid': 'photo-input' }, showPhotos);
    const pdf = pick({ accept: 'application/pdf', 'data-testid': 'pdf-input' }, (f) => void processPdf(f[0]!));
    const epub = pick({ accept: 'application/epub+zip,.epub', 'data-testid': 'epub-input' }, (f) => void processEpub(f[0]!));
    return [
      sheetItem('사진 찍기', () => camera.click()), sheetItem('사진 고르기', () => photos.click()),
      sheetItem('PDF 파일', () => pdf.click()), sheetItem('EPUB 전자책 파일', () => epub.click()),
      h('p', { class: 'muted' }, `사진을 읽는 엔진: ${engine.label}${engine.canExplain ? '' : ' · 해설 없음'}`),
      h('p', { class: 'muted' }, '교보문고·예스24처럼 잠금(DRM)이 걸린 전자책은 가져올 수 없어요.'),
      camera, photos, pdf, epub,
    ];
  });
}

// ---- 사진: 순서·방향 확인 ----
function showPhotos(files: File[]) {
  const turns = files.map(() => 0);
  const urls = files.map((f) => URL.createObjectURL(f));
  const title = h('input', { value: files[0]!.name.replace(/\.[^.]+$/, ''), style: 'font:inherit;padding:8px 12px;border-radius:10px;border:1px solid #ddd;width:100%' });
  const thumbs = h('div', { class: 'thumbs' },
    ...files.map((f, i) => {
      const img = h('img', { src: urls[i]!, alt: f.name });
      return h('div', { class: 'thumb' }, img, h('div', { class: 'muted' }, `${i + 1}쪽`),
        h('button', { onclick: () => { turns[i] = (turns[i]! + 1) % 4; img.style.transform = `rotate(${turns[i]! * 90}deg)`; } }, '↻ 돌리기'));
    }));
  const done = () => urls.forEach((u) => URL.revokeObjectURL(u));
  screen(
    h('header', {}, backButton(() => { done(); showHome(); }), h('h1', {}, '사진 확인')),
    h('div', { class: 'card' },
      h('label', { class: 'muted' }, '제목'), title,
      h('p', { class: 'muted' }, '넣은 순서가 쪽 순서예요. 옆으로 누운 사진은 알아서 세우지만, 거꾸로면 돌려 주세요. 한 쪽씩, 밝은 곳에서 화면 가득 찍으면 글자를 더 잘 읽어요.'),
      thumbs,
      h('button', { class: 'primary', onclick: () => { done(); processPhotos(files, turns, title.value.trim() || '제목 없음'); } }, '글자 읽기 시작'),
    ),
  );
}

function progressScreen(title: string) {
  const bar = h('progress', { max: '1', value: '0' });
  const label = h('p', { class: 'muted' }, '준비 중');
  screen(h('header', {}, h('h1', {}, title)), h('div', { class: 'card' }, label, bar,
    h('p', { class: 'muted' }, '사진은 처음 한 번 글자 데이터를 받느라 오래 걸려요.')));
  return (ratio: number, text: string) => { bar.value = ratio; label.textContent = text; };
}

async function processPhotos(files: File[], turns: number[], title: string) {
  const engine = getEngine(engineName());
  setBack(null);
  const set = progressScreen('글자 읽는 중');
  try {
    const blocks = [];
    const original: string[] = [];
    const explanations: Explanation[] = [];
    const usage: UsageRecord[] = [];
    for (let i = 0; i < files.length; i++) {
      const canvas = await rotatedCanvas(files[i]!, turns[i]!);
      const r = await engine.read(canvas, (p, t) => set((i + p) / files.length, `${i + 1}/${files.length}쪽 · ${t}`));
      // 해설 번호는 쪽 안의 칸 번호라, 앞쪽 칸 수만큼 밀어 준다
      explanations.push(...(r.explanations ?? []).map((x) => ({ ...x, afterBlock: x.afterBlock + blocks.length })));
      blocks.push(...r.blocks);
      original.push(r.original);
      if (r.usage) usage.push(r.usage);
    }
    await finish({ title, source: 'photo', pages: files.length, blocks, originalText: original.join('\n'), engine: engine.name, explanations, usage });
  } catch (e) {
    showHome(e instanceof Error ? e.message : '처리하지 못했어요.');
  }
}

async function processPdf(file: File) {
  const engine = getEngine(engineName());
  const set = progressScreen('PDF 읽는 중');
  try {
    const { blocks, original, pages } = await readPdf(file, engine, set);
    await finish({ title: file.name.replace(/\.pdf$/i, ''), source: 'pdf', pages, blocks, originalText: original, engine: engine.name });
  } catch (e) {
    showHome(e instanceof InputError || e instanceof Error ? e.message : 'PDF를 처리하지 못했어요.');
  }
}

async function processEpub(file: File) {
  const set = progressScreen('전자책 여는 중');
  try {
    set(0.3, '글자 꺼내는 중');
    await new Promise((r) => setTimeout(r, 30)); // 안내 글자가 화면에 먼저 보이게
    const book = await readEpub(file);
    await finish({ title: book.title || file.name.replace(/\.epub$/i, ''), source: 'epub', pages: book.chapters.length, blocks: book.blocks, chapters: book.chapters, originalText: book.original, engine: 'free' });
  } catch (e) {
    showHome(e instanceof Error ? e.message : '전자책을 열지 못했어요.');
  }
}

async function finish(d: Omit<Doc, 'id' | 'createdAt' | 'explanations'> & { explanations?: Explanation[] }) {
  if (d.blocks.length === 0) return showHome('글자를 찾지 못했어요. 사진이 흐리거나 방향이 틀렸을 수 있어요.');
  const doc: Doc = { ...d, id: newId(), createdAt: new Date().toISOString(), explanations: d.explanations ?? [] };
  await saveDoc(doc);
  void navigator.storage?.persist?.(); // 저장 공간이 모자라도 브라우저가 책을 지우지 않게 부탁한다
  openDoc(doc.id);
}

// ---- 설정 ----
async function showSettings() {
  const input = (props: Record<string, string>) => h('input', { ...props, style: 'font:inherit;padding:8px 12px;border-radius:10px;border:1px solid #ddd;width:100%' });
  const name = input({ value: owner(), placeholder: '예: 홍길동', 'aria-label': '워터마크 이름' });
  const key = input({ type: 'password', value: apiKey(), placeholder: 'sk-ant-...', 'aria-label': 'Claude API 키', autocomplete: 'off' });
  const rate = input({ type: 'number', value: String(krwPerUsd()), 'aria-label': '환율', min: '1' });
  // 바꾸는 대로 바로 저장한다. 저장 버튼을 두면 뒤로 갔을 때 고친 것이 말없이 사라진다
  const keep = (saved: boolean) => { if (!saved) toast('설정을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'); };
  name.addEventListener('input', () => keep(setOwner(name.value)));
  key.addEventListener('input', () => keep(setApiKey(key.value)));
  rate.addEventListener('input', () => { if (Number(rate.value) > 0) keep(setKrwPerUsd(Number(rate.value))); });
  const engine = engineName();
  const engineRadios = h('div', { class: 'row', role: 'radiogroup', 'aria-label': '엔진' },
    ...(['free', 'claude'] as const).map((n) => {
      const b = h('button', { role: 'radio', class: n === engine ? 'chip on' : 'chip', 'aria-checked': String(n === engine) }, n === 'free' ? '무료 (Tesseract)' : '유료 (Claude API)');
      b.addEventListener('click', () => { keep(setEngineName(n)); engineRadios.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
      return b;
    }));
  const modelSel = h('select', { 'aria-label': '모델', style: 'font:inherit;padding:8px;border-radius:10px;width:100%' },
    ...MODELS.map((m) => { const o = h('option', { value: m.id }, `${m.name} — ${m.note}`); if (m.id === model()) o.selected = true; return o; }));
  modelSel.addEventListener('change', () => keep(setModel(modelSel.value as ModelId)));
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
  const docs = await listDocs().catch((): Doc[] => []); // 책장을 못 열어도 설정은 바꿀 수 있게
  const total = sumUsd(docs.flatMap((d) => d.usage ?? []));
  const pages = docs.reduce((n, d) => n + (d.usage?.length ?? 0), 0);

  screen(
    h('header', {}, backButton(() => showHome()), h('h1', {}, '설정')),
    h('p', { class: 'muted' }, '바꾸면 바로 저장돼요.'),
    h('div', { class: 'card' }, h('b', {}, '책장 색'), shelf, h('div', { class: 'own' }, h('label', {}, own, '직접 고르기'))),
    backupCard(docs, restored),
    h('div', { class: 'card' },
      h('b', {}, '워터마크 이름'),
      h('p', { class: 'muted' }, '화면과 인쇄물에 흐리게 찍혀요. 기기번호 ' + deviceId().slice(0, 6) + '도 함께 찍혀요.'),
      name),
    h('div', { class: 'card' },
      h('b', {}, '엔진'), engineRadios,
      h('p', { class: 'muted' }, '⚠ 출시 전에는 유료 엔진이 필수예요. 무료 엔진은 해설이 없고 휘어진 사진을 자주 틀려요.'),
      h('label', { class: 'muted' }, '모델'), modelSel,
      h('label', { class: 'muted' }, 'Claude API 키'), key,
      h('p', { class: 'muted' }, '키는 이 기기 브라우저에만 저장돼요. 혼자 쓸 때만 이 방식을 쓰고, 출시할 때는 중계 서버로 바꿔요(M5). 키를 지우려면 칸을 비우세요.'),
      h('label', { class: 'muted' }, '환율 (1달러 = ?원)'), rate),
    h('div', { class: 'card' },
      h('b', {}, '지금까지 쓴 비용'),
      h('p', { 'data-testid': 'total-cost' }, pages ? `${pages}쪽 · ${formatCost(total, krwPerUsd())} · 쪽당 ${formatCost(total / pages, krwPerUsd())}` : '아직 유료 엔진을 쓰지 않았어요.')),
  );
}

// ---- 읽기 ----
const load = (id: string) => getDoc(id).catch((e: unknown) => { toastError(e); return undefined; });

async function openDoc(id: string) {
  const doc = await load(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  showReader(doc, {
    screen,
    backButton: backButton(() => showHome()),
    save: saveDoc,
    decorate: () => showDoc(id),
    cover: () => void editCover(id),
    remove: async () => {
      if (!confirm('이 책을 지울까요? 칠한 문장도 함께 지워져요.')) return;
      try { await deleteDoc(id); } catch (e) { return toastError(e); }
      setReadingPlace(id, null);
      showHome();
    },
  });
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

const coverScreens = (cancel: () => void) => ({ screen, backButton, save: async (next: Doc) => {
  try { await saveDoc(next); } catch (e) { return toastError(e); } // 고르던 화면에 그대로 있어서 다시 누를 수 있다
  await showHome();
}, cancel });

async function editCover(id: string) {
  const doc = await load(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  showCoverEditor(doc, coverScreens(() => void openDoc(id)));
}

// ---- 꾸며서 인쇄 ----
async function showDoc(id: string, a4 = false) {
  const doc = await load(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  const theme: ThemeId = doc.theme ?? DEFAULT_THEME;
  const page = renderBlocks(doc.blocks, { theme, watermark: visibleText(owner(), deviceId(), new Date()), hiddenId: deviceId(), explanations: doc.explanations });
  const sheet = h('div', { class: a4 ? 'sheet a4' : 'sheet' }, page);
  const setTheme = async (t: ThemeId) => { try { await saveDoc({ ...doc, theme: t }); } catch (e) { return toastError(e); } void showDoc(id, a4); };
  screen(
    h('header', { class: 'no-print' }, backButton(() => void openDoc(id)), h('h1', {}, doc.title)),
    h('div', { class: 'no-print toolbar' },
      h('div', { class: 'row', role: 'radiogroup', 'aria-label': '테마' },
        ...THEMES.map((t) => h('button', { role: 'radio', 'aria-checked': String(t.id === theme), class: t.id === theme ? 'chip on' : 'chip', onclick: () => setTheme(t.id),
          style: `--chip:${t.vars['--t-accent']}` }, h('i', {}), t.name))),
      h('div', { class: 'row' },
        h('button', { class: a4 ? 'chip on' : 'chip', onclick: () => showDoc(id, !a4) }, a4 ? '화면 보기' : 'A4 보기'),
        h('button', { class: 'chip', onclick: () => print() }, '인쇄'),
        h('span', { class: 'muted', 'data-testid': 'doc-meta' }, `${doc.source === 'epub' ? '전자책' : doc.engine === 'claude' ? '유료 엔진 (Claude)' : '무료 엔진 (Tesseract)'} · ${lengthLabel(doc)}${doc.usage?.length ? ' · 비용 ' + formatCost(sumUsd(doc.usage), krwPerUsd()) : ''}`))),
    verifyBox(doc.originalText, verify(doc.originalText ?? '', shownText(page))),
    sheet,
  );
}
