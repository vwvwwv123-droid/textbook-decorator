// 화면: 목록 → 넣기(사진·PDF) → 처리 → 보기
import { getEngine } from '../engine';
import type { Doc, Explanation } from '../domain/types';
import type { UsageRecord } from '../domain/cost';
import { formatCost, MODELS, sumUsd, type ModelId } from '../domain/cost';
import { InputError, readPdf } from '../input/pdf';
import { rotatedCanvas } from '../input/photo';
import { deleteDoc, getDoc, listDocs, saveDoc } from '../store/db';
import { renderCover, showCoverEditor } from './cover';
import { h } from './dom';
import { icon } from './icons';
import { installBox } from './install';
import { renderBlocks, shownText } from './render';
import { verify } from '../domain/verify';
import { DEFAULT_THEME, THEMES, type ThemeId } from '../domain/themes';
import { visibleText } from '../domain/watermark';
import { apiKey, deviceId, engineName, krwPerUsd, model, owner, setApiKey, setEngineName, setKrwPerUsd, setModel, setOwner } from '../store/settings';

const app = document.getElementById('app')!;

function screen(...children: (Node | string | null | false | undefined)[]) {
  app.replaceChildren(...children.filter((c): c is Node | string => !!c));
  window.scrollTo(0, 0);
}

function errorBox(msg: string) {
  return h('div', { class: 'error', role: 'alert' }, msg);
}

function backButton(onclick: () => void) {
  return h('button', { class: 'icon-btn', 'aria-label': '뒤로', onclick }, icon('back'));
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
    h('header', { class: 'home' }, h('h1', {}, '내 책장'), h('button', { class: 'icon-btn', onclick: () => showSettings(), 'aria-label': '설정' }, icon('settings'))),
    message ? errorBox(message) : null,
    docs.length === 0 ? h('p', { class: 'empty' }, '아직 넣은 교재가 없어요. 아래에서 사진이나 PDF를 넣으면 책장에 꽂혀요.') : null,
    h('div', { class: 'shelves' },
      ...docs.map((d) =>
        h('button', { class: 'book', 'aria-label': `${d.title}, ${d.pages}쪽`, onclick: () => showDoc(d.id) }, renderCover(d.title, d.id, d.cover, `${d.pages}쪽`))),
    ),
    installBox(),
    h('p', { class: 'muted' }, `엔진: ${engine.label}${engine.canExplain ? '' : ' · 해설 없음'}`),
    engine.name === 'free' ? h('p', { class: 'muted' }, '개발용 무료 엔진이에요. 출시 전에는 유료 엔진(Claude API)으로 반드시 바꿔야 해요.') : null,
    photoInput, pdfInput,
    h('nav', { class: 'tabbar', 'aria-label': '교재 넣기' },
      h('button', { onclick: () => photoInput.click() }, icon('camera'), '사진 넣기'),
      h('button', { onclick: () => pdfInput.click() }, icon('pdf'), 'PDF 넣기')),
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
    h('p', { class: 'muted' }, '처음 한 번은 글자 데이터를 받느라 오래 걸려요.')));
  return (ratio: number, text: string) => { bar.value = ratio; label.textContent = text; };
}

async function processPhotos(files: File[], turns: number[], title: string) {
  const engine = getEngine(engineName());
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

async function finish(d: Omit<Doc, 'id' | 'createdAt' | 'explanations'> & { explanations?: Explanation[] }) {
  if (d.blocks.length === 0) return showHome('글자를 찾지 못했어요. 사진이 흐리거나 방향이 틀렸을 수 있어요.');
  const doc: Doc = { ...d, id: newId(), createdAt: new Date().toISOString(), explanations: d.explanations ?? [] };
  await saveDoc(doc);
  showDoc(doc.id);
}

// ---- 설정 ----
async function showSettings() {
  const input = (props: Record<string, string>) => h('input', { ...props, style: 'font:inherit;padding:8px 12px;border-radius:10px;border:1px solid #ddd;width:100%' });
  const name = input({ value: owner(), placeholder: '예: 홍길동', 'aria-label': '워터마크 이름' });
  const key = input({ type: 'password', value: apiKey(), placeholder: 'sk-ant-...', 'aria-label': 'Claude API 키', autocomplete: 'off' });
  const rate = input({ type: 'number', value: String(krwPerUsd()), 'aria-label': '환율', min: '1' });
  let engine = engineName();
  let chosenModel: ModelId = model();
  const engineRadios = h('div', { class: 'row', role: 'radiogroup', 'aria-label': '엔진' },
    ...(['free', 'claude'] as const).map((n) => {
      const b = h('button', { role: 'radio', class: n === engine ? 'chip on' : 'chip', 'aria-checked': String(n === engine) }, n === 'free' ? '무료 (Tesseract)' : '유료 (Claude API)');
      b.addEventListener('click', () => { engine = n; engineRadios.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
      return b;
    }));
  const modelSel = h('select', { 'aria-label': '모델', style: 'font:inherit;padding:8px;border-radius:10px;width:100%' },
    ...MODELS.map((m) => { const o = h('option', { value: m.id }, `${m.name} — ${m.note}`); if (m.id === chosenModel) o.selected = true; return o; }));
  modelSel.addEventListener('change', () => { chosenModel = modelSel.value as ModelId; });
  const docs = await listDocs();
  const total = sumUsd(docs.flatMap((d) => d.usage ?? []));
  const pages = docs.reduce((n, d) => n + (d.usage?.length ?? 0), 0);

  screen(
    h('header', {}, backButton(() => showHome()), h('h1', {}, '설정')),
    h('div', { class: 'card' },
      h('b', {}, '워터마크 이름'),
      h('p', { class: 'muted' }, '화면과 인쇄물에 흐리게 찍혀요. 기기번호 ' + deviceId().slice(0, 6) + '도 함께 찍혀요.'),
      name),
    h('div', { class: 'card' },
      h('b', {}, '엔진'), engineRadios,
      h('p', { class: 'muted' }, '⚠ 출시 전에는 유료 엔진이 필수예요. 무료 엔진은 해설이 없고 휘어진 사진을 자주 틀려요.'),
      h('label', { class: 'muted' }, '모델'), modelSel,
      h('label', { class: 'muted' }, 'Claude API 키'), key,
      h('p', { class: 'muted' }, '키는 이 기기 브라우저에만 저장돼요. 혼자 쓸 때만 이 방식을 쓰고, 출시할 때는 중계 서버로 바꿔요(M5). 키를 지우려면 칸을 비우고 저장하세요.'),
      h('label', { class: 'muted' }, '환율 (1달러 = ?원)'), rate),
    h('div', { class: 'card' },
      h('b', {}, '지금까지 쓴 비용'),
      h('p', { 'data-testid': 'total-cost' }, pages ? `${pages}쪽 · ${formatCost(total, krwPerUsd())} · 쪽당 ${formatCost(total / pages, krwPerUsd())}` : '아직 유료 엔진을 쓰지 않았어요.')),
    h('p', {}, h('button', { class: 'primary', onclick: () => {
      setOwner(name.value);
      setApiKey(key.value);
      setModel(chosenModel);
      setEngineName(engine);
      if (Number(rate.value) > 0) setKrwPerUsd(Number(rate.value));
      showHome();
    } }, '저장')),
  );
}

// ---- 보기 ----
async function showDoc(id: string, a4 = false) {
  const doc = await getDoc(id);
  if (!doc) return showHome('문서를 찾지 못했어요.');
  const theme: ThemeId = doc.theme ?? DEFAULT_THEME;
  const page = renderBlocks(doc.blocks, { theme, watermark: visibleText(owner(), deviceId(), new Date()), hiddenId: deviceId(), explanations: doc.explanations });
  const sheet = h('div', { class: a4 ? 'sheet a4' : 'sheet' }, page);
  const setTheme = async (t: ThemeId) => { await saveDoc({ ...doc, theme: t }); showDoc(id, a4); };
  screen(
    h('header', { class: 'no-print' }, backButton(() => showHome()), h('h1', {}, doc.title)),
    h('div', { class: 'no-print toolbar' },
      h('div', { class: 'row', role: 'radiogroup', 'aria-label': '테마' },
        ...THEMES.map((t) => h('button', { role: 'radio', 'aria-checked': String(t.id === theme), class: t.id === theme ? 'chip on' : 'chip', onclick: () => setTheme(t.id),
          style: `--chip:${t.vars['--t-accent']}` }, h('i', {}), t.name))),
      h('div', { class: 'row' },
        h('button', { class: a4 ? 'chip on' : 'chip', onclick: () => showDoc(id, !a4) }, a4 ? '📱 화면 보기' : '📄 A4 보기'),
        h('button', { class: 'chip', onclick: () => print() }, '🖨 인쇄'),
        h('button', { class: 'chip', onclick: () => showCoverEditor(doc, {
          screen,
          save: async (next) => { await saveDoc(next); await showHome(); },
          cancel: () => void showDoc(id, a4),
        }) }, doc.cover ? '표지 바꾸기' : '표지 만들기'),
        h('span', { class: 'muted', 'data-testid': 'doc-meta' }, `${doc.engine === 'claude' ? '유료 엔진 (Claude)' : '무료 엔진 (Tesseract)'} · ${doc.pages}쪽${doc.usage?.length ? ' · 비용 ' + formatCost(sumUsd(doc.usage), krwPerUsd()) : ''}`))),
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
