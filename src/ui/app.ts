// 화면: 목록 → 넣기(사진·PDF) → 처리 → 보기
import { getEngine } from '../engine';
import type { Doc, EngineName } from '../domain/types';
import { InputError, readPdf } from '../input/pdf';
import { rotatedCanvas } from '../input/photo';
import { deleteDoc, getDoc, listDocs, saveDoc } from '../store/db';
import { h } from './dom';
import { renderBlocks, shownText } from './render';
import { verify } from '../domain/verify';
import { DEFAULT_THEME, THEMES, type ThemeId } from '../domain/themes';
import { visibleText } from '../domain/watermark';
import { deviceId, owner, setOwner } from '../store/settings';

const app = document.getElementById('app')!;
const engineName = (): EngineName => (localStorage.getItem('engine') as EngineName) || 'free';

function screen(...children: (Node | string | null | false | undefined)[]) {
  app.replaceChildren(...children.filter((c): c is Node | string => !!c));
  window.scrollTo(0, 0);
}

function errorBox(msg: string) {
  return h('div', { class: 'error', role: 'alert' }, msg);
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---- 목록 ----
export async function showHome(message?: string) {
  const docs = await listDocs();
  const photoInput = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', 'data-testid': 'photo-input' });
  const pdfInput = h('input', { type: 'file', accept: 'application/pdf', class: 'hidden', 'data-testid': 'pdf-input' });
  photoInput.addEventListener('change', () => photoInput.files?.length && showPhotos([...photoInput.files]));
  pdfInput.addEventListener('change', () => pdfInput.files?.[0] && processPdf(pdfInput.files[0]));
  const engine = getEngine(engineName());

  screen(
    h('header', {}, h('h1', {}, '📚 교재꾸미기'), h('button', { onclick: () => showSettings(), 'aria-label': '설정' }, '⚙')),
    message ? errorBox(message) : null,
    h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: () => photoInput.click() }, '📷 사진 넣기'),
        h('button', { class: 'primary', onclick: () => pdfInput.click() }, '📄 PDF 넣기'),
      ),
      h('p', { class: 'muted' }, `엔진: ${engine.label}${engine.canExplain ? '' : ' · 해설 없음'}`),
      photoInput, pdfInput,
    ),
    engine.name === 'free' ? h('div', { class: 'warn' }, '⚠ 개발용 무료 엔진이에요. 출시 전에는 유료 엔진(Claude API)으로 반드시 바꿔야 해요.') : null,
    h('div', { class: 'doclist' },
      docs.length === 0 ? h('p', { class: 'muted' }, '아직 넣은 교재가 없어요.') : null,
      ...docs.map((d) =>
        h('button', { class: 'item', onclick: () => showDoc(d.id) },
          h('b', {}, d.title), h('br'),
          h('span', { class: 'muted' }, `${d.source === 'pdf' ? 'PDF' : '사진'} ${d.pages}쪽 · ${d.createdAt.slice(0, 10)}`))),
    ),
  );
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
    h('header', {}, h('button', { onclick: () => { done(); showHome(); } }, '←'), h('h1', {}, '사진 확인')),
    h('div', { class: 'card' },
      h('label', { class: 'muted' }, '제목'), title,
      h('p', { class: 'muted' }, '글자가 바로 서 있게 돌려 주세요. 넣은 순서가 쪽 순서예요.'),
      thumbs,
      h('button', { class: 'primary', onclick: () => { done(); processPhotos(files, turns, title.value.trim() || '제목 없음'); } }, '글자 읽기 시작'),
    ),
  );
}

function progressScreen(title: string) {
  const bar = h('progress', { max: '1', value: '0' });
  const label = h('p', { class: 'muted' }, '준비 중');
  screen(h('header', {}, h('h1', {}, title)), h('div', { class: 'card' }, label, bar,
    h('p', { class: 'muted' }, '처음 한 번은 글자 데이터를 받느라 오래 걸려요.')));
  return (ratio: number, text: string) => { bar.value = ratio; label.textContent = text; };
}

async function processPhotos(files: File[], turns: number[], title: string) {
  const engine = getEngine(engineName());
  const set = progressScreen('글자 읽는 중');
  try {
    const blocks = [];
    const original: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const canvas = await rotatedCanvas(files[i]!, turns[i]!);
      const r = await engine.read(canvas, (p, t) => set((i + p) / files.length, `${i + 1}/${files.length}쪽 · ${t}`));
      blocks.push(...r.blocks);
      original.push(r.original);
    }
    await finish({ title, source: 'photo', pages: files.length, blocks, originalText: original.join('\n'), engine: engine.name });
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

async function finish(d: Omit<Doc, 'id' | 'createdAt' | 'explanations'>) {
  if (d.blocks.length === 0) return showHome('글자를 찾지 못했어요. 사진이 흐리거나 방향이 틀렸을 수 있어요.');
  const doc: Doc = { ...d, id: newId(), createdAt: new Date().toISOString(), explanations: [] };
  await saveDoc(doc);
  showDoc(doc.id);
}

// ---- 설정 ----
function showSettings() {
  const name = h('input', { value: owner(), placeholder: '예: 홍길동', 'aria-label': '워터마크 이름', style: 'font:inherit;padding:8px 12px;border-radius:10px;border:1px solid #ddd;width:100%' });
  screen(
    h('header', {}, h('button', { onclick: () => showHome() }, '←'), h('h1', {}, '설정')),
    h('div', { class: 'card' },
      h('b', {}, '워터마크 이름'),
      h('p', { class: 'muted' }, '화면과 인쇄물에 흐리게 찍혀요. 기기번호 ' + deviceId().slice(0, 6) + '도 함께 찍혀요.'),
      name,
      h('p', {}, h('button', { class: 'primary', onclick: () => { setOwner(name.value); showHome(); } }, '저장'))),
    h('div', { class: 'card' },
      h('b', {}, '엔진'),
      h('p', { class: 'muted' }, '무료 엔진 (Tesseract) 사용 중. 유료 엔진(Claude API)은 M4에서 연결해요 — 출시 전 필수.')),
  );
}

// ---- 보기 ----
async function showDoc(id: string, a4 = false) {
  const doc = await getDoc(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  const theme: ThemeId = doc.theme ?? DEFAULT_THEME;
  const page = renderBlocks(doc.blocks, { theme, watermark: visibleText(owner(), deviceId(), new Date()), hiddenId: deviceId() });
  const sheet = h('div', { class: a4 ? 'sheet a4' : 'sheet' }, page);
  const setTheme = async (t: ThemeId) => { await saveDoc({ ...doc, theme: t }); showDoc(id, a4); };
  screen(
    h('header', { class: 'no-print' }, h('button', { onclick: () => showHome() }, '←'), h('h1', {}, doc.title)),
    h('div', { class: 'no-print toolbar' },
      h('div', { class: 'row', role: 'radiogroup', 'aria-label': '테마' },
        ...THEMES.map((t) => h('button', { role: 'radio', 'aria-checked': String(t.id === theme), class: t.id === theme ? 'chip on' : 'chip', onclick: () => setTheme(t.id),
          style: `--chip:${t.vars['--t-accent']}` }, h('i', {}), t.name))),
      h('div', { class: 'row' },
        h('button', { class: a4 ? 'chip on' : 'chip', onclick: () => showDoc(id, !a4) }, a4 ? '📱 화면 보기' : '📄 A4 보기'),
        h('button', { class: 'chip', onclick: () => print() }, '🖨 인쇄'),
        h('span', { class: 'muted' }, `${getEngine(doc.engine).label} · ${doc.pages}쪽`))),
    verifyBox(doc.originalText, shownText(page)),
    sheet,
    h('div', { class: 'row no-print', style: 'margin-top:14px' },
      h('button', { onclick: async () => { if (confirm('이 문서를 지울까요?')) { await deleteDoc(doc.id); showHome(); } } }, '🗑 지우기')),
  );
}

// ---- 원문 대조 (F8) ----
function verifyBox(original: string | undefined, shown: string): HTMLElement {
  if (original === undefined) return h('div', { class: 'verify no-print muted' }, '원문 대조: 원문 기록이 없는 예전 문서예요.');
  const r = verify(original, shown);
  if (r.ok) return h('div', { class: 'verify ok no-print', 'data-testid': 'verify' }, `✅ 원문 대조: 글자가 원문과 같아요 (${r.sentences}문장)`);
  const label = { missing: '빠짐', added: '더해짐', changed: '바뀜' } as const;
  return h('details', { class: 'verify bad no-print', 'data-testid': 'verify' },
    h('summary', {}, `⚠ 원문 대조: 원문과 다른 곳 ${r.changes.length}군데`),
    h('ul', {}, ...r.changes.map((c) => h('li', {},
      h('b', {}, label[c.kind] + ' '),
      c.original ? h('div', {}, '원문: ', h('del', {}, c.original)) : null,
      c.shown ? h('div', {}, '화면: ', h('ins', {}, c.shown)) : null))));
}
