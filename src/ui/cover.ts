// 책 표지 그리기 + 표지 만들기 화면 (사진 → 그림 부분 고르기 → 색 고르기)
import { ART, coverColors, defaultCover, packArt, PALETTES, simplify, titleLines, unpackArt, type Cover } from '../domain/cover';
import type { Doc } from '../domain/types';
import { readCoverTitle } from '../engine/free';
import { h } from './dom';
import { icon } from './icons';

/** 표지 사진이 없는 책의 기본 그림 (색은 CSS 변수) */
const SHAPES = [
  '<g fill="currentColor"><path d="M4 72h19v16H4zM27 58h19v30H27zM50 42h19v46H50zM73 26h19v62H73z"/></g><path d="M96 8h19v80H96z" fill="var(--c-pop)"/>',
  '<circle cx="60" cy="46" r="42" fill="currentColor"/><path d="M60 46V4a42 42 0 0 1 36 63z" fill="var(--c-pop)"/><circle cx="60" cy="46" r="14" fill="var(--c-bg)"/>',
  '<path d="M18 20L60 46 102 16M60 46L28 76M60 46l38 28" stroke="currentColor" stroke-width="5" fill="none"/><circle cx="60" cy="46" r="15" fill="var(--c-pop)"/><g fill="currentColor"><circle cx="18" cy="20" r="10"/><circle cx="102" cy="16" r="10"/><circle cx="28" cy="76" r="10"/><circle cx="98" cy="74" r="10"/></g>',
  '<path d="M0 50q15-44 30 0t30 0 30 0 30 0v40H0z" fill="currentColor"/><circle cx="92" cy="18" r="13" fill="var(--c-pop)"/>',
];

export function renderCover(title: string, id: string, cover: Cover | undefined, foot = ''): HTMLElement {
  const base = defaultCover(id);
  const color = cover ?? base;
  const [bg, , ink, pop] = coverColors(color);
  const lines = titleLines(title);
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  const size = Math.max(8, Math.min(15, 84 / longest, 60 / lines.length));
  const el = h('span', { class: 'cover', style: `--c-bg:${bg};--c-ink:${ink};--c-pop:${pop}` });
  if (cover?.art) el.append(paintArt(unpackArt(cover.art), color));
  else {
    const art = h('span', { class: 'shape', 'aria-hidden': 'true' });
    art.innerHTML = `<svg viewBox="0 0 120 90">${SHAPES[base.shape]}</svg>`;
    el.append(art);
  }
  el.append(h('b', { style: `font-size:${size}cqw` }, lines.join('\n')));
  if (foot) el.append(h('small', {}, foot));
  return el;
}

function paintArt(map: Uint8Array, color: { bg: string; pop: string }): HTMLCanvasElement {
  const canvas = h('canvas', { width: String(ART), height: String(ART), 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(ART, ART);
  const colors = coverColors(color).map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  map.forEach((role, i) => { const c = colors[role]!; img.data.set([c[0]!, c[1]!, c[2]!, 255], i * 4); });
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export interface CoverScreens {
  screen: (...children: (Node | string | null)[]) => void;
  backButton: (go: () => void) => HTMLElement;
  save: (doc: Doc) => Promise<void>;
  /** 저장하지 않고 돌아가기 */
  cancel: () => void;
}

/** 표지 고르기 화면. 저장을 눌러야 문서가 바뀐다 */
export function showCoverEditor(doc: Doc, ui: CoverScreens): void {
  const start = defaultCover(doc.id);
  let cover: Cover = doc.cover ?? { bg: start.bg, pop: start.pop };
  let title = doc.title;

  function palette(error?: string) {
    const preview = h('div', { class: 'cover-big', 'data-testid': 'cover-preview' });
    const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': '색 조합' });
    const own = (label: string, key: 'bg' | 'pop') => {
      const input = h('input', { type: 'color', 'aria-label': label + '색 직접 고르기' });
      input.addEventListener('input', () => { cover = { ...cover, [key]: input.value }; draw(); });
      return { input, el: h('label', {}, input, label) };
    };
    const bg = own('바탕', 'bg'), pop = own('포인트', 'pop');
    const choices = [...(cover.photo ? [{ name: '원본 색', ...cover.photo }] : []), ...PALETTES];
    const buttons = choices.map((p) => {
      const b = h('button', { role: 'radio', onclick: () => { cover = { ...cover, bg: p.bg, pop: p.pop }; draw(); } },
        h('i', { style: `background:linear-gradient(90deg,${p.bg} 66%,${p.pop} 66%)` }), p.name);
      return { b, p };
    });
    swatches.append(...buttons.map((x) => x.b));
    const name = h('input', { type: 'text', class: 'field', value: title, maxlength: '60', 'aria-label': '책 제목' });
    name.addEventListener('input', () => { title = name.value; draw(); });
    const draw = () => {
      preview.replaceChildren(renderCover(title, doc.id, cover));
      for (const { b, p } of buttons) b.setAttribute('aria-checked', String(p.bg === cover.bg && p.pop === cover.pop));
      bg.input.value = cover.bg;
      pop.input.value = cover.pop;
    };
    const file = photoInput((f) => void crop(f)), camera = photoInput((f) => void crop(f), true);
    draw();
    ui.screen(
      h('header', {}, ui.backButton(ui.cancel), h('h1', {}, '표지 고르기')),
      error ? h('div', { class: 'error', role: 'alert' }, error) : null,
      h('div', { class: 'cover-edit' }, h('div', {}, preview, file, camera,
      h('button', { class: 'wide', onclick: () => camera.click() }, icon('camera'), '책 표지 찍기'),
      h('button', { class: 'wide', onclick: () => file.click() }, '표지 사진 고르기')), h('div', {},
      h('label', { class: 'field-label' }, '책 제목', name),
      swatches,
      h('div', { class: 'own' }, bg.el, pop.el),
      h('button', { class: 'wide primary', onclick: () => void ui.save({ ...doc, title: title.trim() || doc.title, cover }) }, '이 표지로 하기'))),
    );
  }

  async function crop(f: File) {
    let photo: HTMLCanvasElement;
    try {
      photo = await loadPhoto(f);
    } catch {
      return palette('이 사진은 열 수 없어요. 다른 사진을 넣어 주세요.');
    }
    let cx = 0.5, cy = 0.55, scale = 0.62;
    const box = h('div', { class: 'crop-box' });
    // 세로로 긴 사진도 아래 버튼이 보이게 화면 높이의 반쯤으로 줄인다
    const frame = h('div', { class: 'crop', style: `width:min(100%, ${(55 * photo.width) / photo.height}vh)` }, photo, box);
    const area = () => {
      const s = scale * Math.min(photo.width, photo.height);
      const x = Math.max(0, Math.min(photo.width - s, cx * photo.width - s / 2)), y = Math.max(0, Math.min(photo.height - s, cy * photo.height - s / 2));
      return { x, y, s };
    };
    const place = () => {
      const { x, y, s } = area();
      Object.assign(box.style, { left: `${(100 * x) / photo.width}%`, top: `${(100 * y) / photo.height}%`, width: `${(100 * s) / photo.width}%`, height: `${(100 * s) / photo.height}%` });
    };
    let dragging = false;
    const move = (e: PointerEvent) => {
      const r = frame.getBoundingClientRect();
      cx = (e.clientX - r.left) / r.width;
      cy = (e.clientY - r.top) / r.height;
      place();
    };
    frame.addEventListener('pointerdown', (e) => { dragging = true; frame.setPointerCapture(e.pointerId); move(e); });
    frame.addEventListener('pointermove', (e) => { if (dragging) move(e); });
    for (const end of ['pointerup', 'pointercancel']) frame.addEventListener(end, () => { dragging = false; });
    const size = h('input', { type: 'range', min: '25', max: '100', value: '62', 'aria-label': '네모 크기' });
    size.addEventListener('input', () => { scale = Number(size.value) / 100; place(); });

    const name = h('input', { type: 'text', class: 'field', value: title, maxlength: '60', 'aria-label': '책 제목' });
    name.addEventListener('input', () => { title = name.value; });
    // 읽은 제목은 제안만 한다. 이미 적은 제목을 마음대로 바꾸지 않는다
    const hint = h('p', { class: 'muted', 'aria-live': 'polite' }, '사진에서 제목을 읽는 중');
    readCoverTitle(photo).then((found) => {
      if (!found) { hint.textContent = '제목을 읽지 못했어요. 직접 적어 주세요.'; return; }
      hint.replaceChildren(h('button', { class: 'suggest', onclick: () => { title = name.value = found; hint.textContent = ''; } }, `읽은 제목 쓰기: ${found}`));
    }, () => { hint.textContent = '제목을 읽지 못했어요. 직접 적어 주세요.'; });

    place();
    ui.screen(
      h('header', {}, ui.backButton(() => palette()), h('h1', {}, '표지 찍기')),
      frame,
      h('label', { class: 'field-label' }, '네모를 끌어 그림 부분에 맞춰 주세요', size),
      h('label', { class: 'field-label' }, '책 제목', name), hint,
      h('button', { class: 'wide primary', onclick: () => {
        const { x, y, s } = area();
        const made = simplify(pixels(photo, x, y, s));
        const colors = { bg: made.bg, pop: made.pop };
        cover = { ...colors, photo: colors, art: packArt(made.map) };
        palette();
      } }, '표지로 바꾸기'),
    );
  }

  palette();
}

function photoInput(onPick: (f: File) => void, camera = false): HTMLInputElement {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'hidden', 'data-testid': camera ? 'cover-camera' : 'cover-input', ...(camera ? { capture: 'environment' } : {}) });
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) onPick(f); });
  return input;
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
