// 책 표지 보여 주기 + 표지 만들기 (사진 → 네모 맞추기 → 후보·색 고르기)
import { ART, colorChoices, COVER_STYLES, coverColors, cropArea, defaultCover, packArt, simplify, unpackArt, type Cover, type CoverStyle } from '../domain/cover';
import type { Doc } from '../domain/types';
import { readCoverTitle } from '../engine/free';
import { coverCanvas, shapeMap } from './coverArt';
import { h } from './dom';
import { openSheet } from './sheet';

export function renderCover(title: string, id: string, cover: Cover | undefined, width = 440): HTMLElement {
  const base = defaultCover(id), color = cover ?? base;
  const map = cover?.art ? unpackArt(cover.art) : shapeMap(base.shape);
  return h('span', { class: 'cover', style: `background:${coverColors(color)[0]}` },
    coverCanvas({ bg: color.bg, pop: color.pop, style: cover?.style ?? 'flat', map, title }, width));
}

export interface CoverScreens {
  screen: (...children: (Node | string | null)[]) => void;
  backButton: (go: () => void) => HTMLElement;
  save: (doc: Doc) => Promise<void>;
  /** 저장하지 않고 돌아가기 */
  cancel: () => void;
}

/** 책장에서 길게 눌렀을 때: 표지 설정 판 */
export const openCoverSheet = (doc: Doc, ui: CoverScreens) => editor(doc, ui).sheet();
/** 후보·색 고르기 화면. 저장을 눌러야 문서가 바뀐다 */
export const showCoverEditor = (doc: Doc, ui: CoverScreens) => editor(doc, ui).pick();

function editor(doc: Doc, ui: CoverScreens) {
  const start = defaultCover(doc.id);
  let cover: Cover = doc.cover ?? { bg: start.bg, pop: start.pop };
  let title = doc.title;
  const shown = () => title.trim() || doc.title;

  const titleField = (changed: () => void = () => {}) => {
    const name = h('input', { type: 'text', class: 'field', value: title, maxlength: '60', 'aria-label': '책 제목' });
    name.addEventListener('input', () => { title = name.value; changed(); });
    return name;
  };
  /** 사진 넣는 버튼 둘. 요즘 갤럭시는 사진 고르기 화면에 카메라가 없어서 따로 둔다 */
  const photoButtons = (close: () => void, back: () => void) => {
    const input = (camera: boolean) => {
      const el = h('input', { type: 'file', accept: 'image/*', class: 'hidden', 'data-testid': camera ? 'cover-camera' : 'cover-input', ...(camera ? { capture: 'environment' } : {}) });
      el.addEventListener('change', () => { const f = el.files?.[0]; if (f) { close(); void crop(f, back); } });
      return el;
    };
    const camera = input(true), file = input(false);
    return [camera, file,
      h('button', { class: 'wide primary', onclick: () => camera.click() }, '책 표지 찍기'),
      h('button', { class: 'wide', onclick: () => file.click() }, '사진에서 고르기')];
  };

  function sheet() {
    openSheet('표지 설정', (close) => [
      h('div', { class: 'cover-now' }, renderCover(title, doc.id, cover, 220), h('span', {}, doc.title)),
      ...photoButtons(close, ui.cancel),
      h('button', { class: 'wide', onclick: () => { close(); pick(); } }, '디자인과 색만 바꾸기'),
    ]);
  }

  function pick(error?: string) {
    const map = cover.art ? unpackArt(cover.art) : shapeMap(start.shape);
    const colors = colorChoices(cover.photo);
    const preview = h('div', { class: 'cover-big', 'data-testid': 'cover-preview' });
    const styleName = h('b', {}), colorName = h('b', {});
    const styles = COVER_STYLES.map((s) => ({ s, b: h('button', { role: 'radio', 'aria-label': s.name, onclick: () => { cover = { ...cover, style: s.id }; draw(); } }) }));
    const chips = colors.map((p) => ({ p, b: h('button', { role: 'radio', 'aria-label': p.name, style: `--b:${p.bg};--p:${p.pop}`, onclick: () => setColor(p) }) }));
    const setColor = (c: { bg: string; pop: string }) => { cover = { ...cover, bg: c.bg, pop: c.pop }; drawAll(); };
    const picture = (style: CoverStyle, width: number) => coverCanvas({ bg: cover.bg, pop: cover.pop, style, map, title: shown() }, width);

    const draw = () => {
      const style = cover.style ?? 'flat';
      preview.replaceChildren(h('span', { class: 'cover' }, picture(style, 600)));
      for (const { s, b } of styles) b.setAttribute('aria-checked', String(s.id === style));
      styleName.textContent = COVER_STYLES.find((s) => s.id === style)!.name;
      const chosen = colors.find((p) => p.bg === cover.bg && p.pop === cover.pop);
      for (const { p, b } of chips) b.setAttribute('aria-checked', String(p === chosen));
      own.classList.toggle('on', !chosen);
      colorName.textContent = chosen?.name ?? '직접 고른 색';
    };
    const drawAll = () => { for (const { s, b } of styles) b.replaceChildren(h('span', { class: 'cover' }, picture(s.id, 200))); draw(); };

    const own = h('button', { class: 'own-color', onclick: () => openSheet('색 직접 고르기', () => [h('div', { class: 'own' }, ...([['바탕', 'bg'], ['포인트', 'pop']] as const).map(([label, key]) => {
      const input = h('input', { type: 'color', 'aria-label': label + '색 직접 고르기' });
      input.value = cover[key];
      input.addEventListener('input', () => setColor({ ...cover, [key]: input.value }));
      return h('label', {}, input, label);
    }))], 'look') }, '직접');
    const change = () => openSheet('사진·제목 바꾸기', (close) => [
      h('label', { class: 'field-label' }, '책 제목', titleField(drawAll)),
      ...photoButtons(close, () => pick()),
    ]);

    drawAll();
    ui.screen(
      h('header', {}, ui.backButton(ui.cancel), h('h1', {}, '표지 고르기'), h('button', { class: 'link', onclick: change }, '사진·제목')),
      error ? h('div', { class: 'error', role: 'alert' }, error) : null,
      h('div', { class: 'cover-edit' }, preview, h('div', {},
        h('div', { class: 'pick-label' }, '디자인', styleName),
        h('div', { class: 'cover-styles', role: 'radiogroup', 'aria-label': '디자인' }, ...styles.map((x) => x.b)),
        h('div', { class: 'pick-label' }, '색', colorName),
        h('div', { class: 'cover-colors', role: 'radiogroup', 'aria-label': '색' }, ...chips.map((x) => x.b), own),
        h('button', { class: 'wide primary', onclick: () => void ui.save({ ...doc, title: shown(), cover: { ...cover, style: cover.style ?? 'flat' } }) }, '이 표지로 하기'))),
    );
  }

  async function crop(f: File, back: () => void) {
    let photo: HTMLCanvasElement;
    try {
      photo = await loadPhoto(f);
    } catch {
      return pick('이 사진은 열 수 없어요. 다른 사진을 넣어 주세요.');
    }
    let cx = 0.5, cy = 0.5, scale = 0.88;
    const box = h('div', { class: 'crop-box' }, h('span', {}, '제목 자리'));
    // 세로로 긴 사진도 아래 버튼이 보이게 화면 높이의 반쯤으로 줄인다
    const frame = h('div', { class: 'crop', 'data-testid': 'crop', style: `width:min(100%, ${(50 * photo.width) / photo.height}vh)` }, photo, box);
    const place = () => {
      const a = cropArea(photo.width, photo.height, cx, cy, scale);
      // 가장자리에 닿으면 거기서 멈춘 자리를 기억해, 되돌릴 때 바로 따라오게 한다
      cx = (a.x + a.w / 2) / photo.width;
      cy = (a.y + a.h / 2) / photo.height;
      Object.assign(box.style, { left: `${(100 * a.x) / photo.width}%`, top: `${(100 * a.y) / photo.height}%`, width: `${(100 * a.w) / photo.width}%`, height: `${(100 * a.h) / photo.height}%` });
      return a.art;
    };
    let last: { x: number; y: number } | null = null;
    frame.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; frame.setPointerCapture(e.pointerId); });
    frame.addEventListener('pointermove', (e) => {
      if (!last) return;
      const r = frame.getBoundingClientRect();
      cx += (e.clientX - last.x) / r.width;
      cy += (e.clientY - last.y) / r.height;
      last = { x: e.clientX, y: e.clientY };
      place();
    });
    for (const end of ['pointerup', 'pointercancel']) frame.addEventListener(end, () => { last = null; });
    const size = h('input', { type: 'range', min: '25', max: '100', value: String(scale * 100), 'aria-label': '네모 크기' });
    size.addEventListener('input', () => { scale = Number(size.value) / 100; place(); });

    const name = titleField();
    // 읽은 제목은 제안만 한다. 이미 적은 제목을 마음대로 바꾸지 않는다
    const hint = h('p', { class: 'muted', 'aria-live': 'polite' }, '사진에서 제목을 읽는 중');
    readCoverTitle(photo).then((found) => {
      if (!found) { hint.textContent = '제목을 읽지 못했어요. 직접 적어 주세요.'; return; }
      hint.replaceChildren(h('button', { class: 'suggest', onclick: () => { title = name.value = found; hint.textContent = ''; } }, `읽은 제목 쓰기: ${found}`));
    }, () => { hint.textContent = '제목을 읽지 못했어요. 직접 적어 주세요.'; });

    const make = h('button', { class: 'wide primary', onclick: async () => {
      make.disabled = true;
      make.textContent = '후보 만드는 중';
      await new Promise((r) => setTimeout(r, 30)); // 안내 글자가 먼저 보이게
      const a = place();
      const made = simplify(pixels(photo, a.x, a.y, a.size));
      const colors = { bg: made.bg, pop: made.pop };
      cover = { ...colors, style: cover.style ?? 'flat', photo: colors, art: packArt(made.map) };
      pick();
    } }, '표지 후보 만들기');

    place();
    ui.screen(
      h('header', {}, ui.backButton(back), h('h1', {}, '표지 찍기')),
      frame,
      h('label', { class: 'field-label' }, '네모를 끌어 책 표지에 맞춰 주세요', size),
      h('label', { class: 'field-label' }, '책 제목', name), hint, make,
    );
  }

  return { sheet, pick };
}

async function loadPhoto(f: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const canvas = h('canvas', { width: String(Math.max(1, Math.round(bmp.width * k))), height: String(Math.max(1, Math.round(bmp.height * k))) });
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas;
}

/** 고른 네모를 작게 줄였다 키워 잔글씨·무늬를 뭉갠다 (iOS는 canvas filter가 없어 이 방법을 쓴다) */
function pixels(photo: HTMLCanvasElement, x: number, y: number, s: number): Uint8ClampedArray {
  const step = (src: HTMLCanvasElement, sx: number, sy: number, ss: number, to: number) => {
    const c = h('canvas', { width: String(to), height: String(to) });
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, sx, sy, ss, ss, 0, 0, to, to);
    return c;
  };
  const half = step(photo, x, y, s, 240), small = step(step(half, 0, 0, 240, 120), 0, 0, 120, 60);
  return step(small, 0, 0, 60, ART).getContext('2d')!.getImageData(0, 0, ART, ART).data;
}
