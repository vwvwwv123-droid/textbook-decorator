// 책 표지 보여 주기 + 표지 만들기 (사진 → 네모 맞추기 → 후보·색 고르기)
import { coverArt, PHOTO_H, PHOTO_W } from '../domain/art';
import { colorChoices, coverColors, cropArea, defaultCover, motifOf, picOf, PLAIN_STYLES, stylesFor, unpackArt, type Cover, type PhotoStyle, type Pic, type PlainStyle, type ShapeStyle } from '../domain/cover';
import { unpackPrint } from '../domain/print';
import { findBook, flattenQuad, type Point } from '../domain/quad';
import type { Book } from '../domain/types';
import { readCoverTitle } from '../engine/free';
import { coverCanvas, shapeMap, type CoverDrawing } from './coverArt';
import { h } from './dom';
import { openSheet } from './sheet';

/** 저장된 표지를 풀어, 디자인·색·제목만 바꿔 가며 그릴 수 있게 한다 */
function painter(cover: Cover | undefined, pic: Pic, shape: number): (c: { bg: string; pop: string; style?: string; title: string }) => CoverDrawing {
  const styles = stylesFor(cover, pic);
  const style = (id?: string) => (styles.find((s) => s.id === id) ?? styles[0]).id;
  if (pic === 'none') return (c) => ({ bg: c.bg, pop: c.pop, title: c.title, style: style(c.style) as PlainStyle });
  if (pic === 'photo' && cover?.print) {
    const print = { ...unpackPrint(cover.print), colors: cover.print.colors }, photo = cover.photo ?? cover;
    return (c) => ({ bg: c.bg, pop: c.pop, title: c.title, print, photo, style: style(c.style) as PhotoStyle });
  }
  const art = pic === 'photo' && cover?.art ? unpackArt(cover.art) : null;
  return (c) => ({ bg: c.bg, pop: c.pop, title: c.title, map: art ?? shapeMap(motifOf(c.title) ?? shape), style: style(c.style) as ShapeStyle });
}

export function renderCover(title: string, id: string, cover: Cover | undefined, width = 440): HTMLElement {
  const base = defaultCover(id), color = cover ?? { ...base, style: PLAIN_STYLES[base.shape]!.id };
  return h('span', { class: 'cover', style: `background:${coverColors(color)[0]}` },
    coverCanvas(painter(cover, picOf(cover, title), base.shape)({ ...color, title }), width));
}

export interface CoverScreens {
  screen: (...children: (Node | string | null)[]) => void;
  backButton: (go: () => void) => HTMLElement;
  save: (change: Pick<Book, 'title' | 'cover'>) => Promise<void>;
  /** 저장하지 않고 돌아가기 */
  cancel: () => void;
}
/** 책장에서 길게 눌렀을 때만 쓰는 일 */
export interface ShelfActions { rename: (title: string) => void; remove: () => void }

/** 책장에서 길게 눌렀을 때: 제목, 표지, 지우기 */
export const openBookSheet = (doc: Book, ui: CoverScreens, act: ShelfActions) => editor(doc, ui).sheet(act);
/** 후보·색 고르기 화면. 저장을 눌러야 문서가 바뀐다 */
export const showCoverEditor = (doc: Book, ui: CoverScreens) => editor(doc, ui).pick();

function editor(doc: Book, ui: CoverScreens) {
  const start = defaultCover(doc.id);
  let cover: Cover = doc.cover ?? { bg: start.bg, pop: start.pop, pic: picOf(undefined, doc.title), style: picOf(undefined, doc.title) === 'none' ? PLAIN_STYLES[start.shape]!.id : 'flat' };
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

  function sheet(act: ShelfActions) {
    openSheet('책 설정', (close) => {
      // 제목을 고쳤을 때만 저장 단추가 나온다
      const save = h('button', { class: 'primary', onclick: () => { close(); act.rename(shown()); } }, '제목 저장');
      save.hidden = true;
      return [
        h('div', { class: 'cover-now' }, renderCover(title, doc.id, cover, 220), h('div', {}, titleField(() => { save.hidden = shown() === doc.title; }), save)),
        ...photoButtons(close, ui.cancel),
        h('button', { class: 'wide', onclick: () => { close(); pick(); } }, '디자인과 색만 바꾸기'),
        h('button', { class: 'wide danger', onclick: () => { close(); act.remove(); } }, '책 지우기'),
      ];
    });
  }

  function pick(error?: string) {
    const pic = picOf(cover, title), paint = painter(cover, pic, start.shape);
    const choices: readonly { id: NonNullable<Cover['style']>; name: string }[] = stylesFor(cover, pic);
    if (!choices.some((s) => s.id === cover.style)) cover = { ...cover, style: choices[0]!.id };
    const colors = colorChoices(cover.photo);
    const preview = h('div', { class: 'cover-big', 'data-testid': 'cover-preview' });
    const pics = ([['photo', '사진 그림'], ['title', '제목 그림'], ['none', '그림 없이']] as const).filter(([id]) => id !== 'photo' || cover.art || cover.print)
      .map(([id, name]) => h('button', { role: 'radio', 'aria-checked': String(id === pic), onclick: () => { cover = { ...cover, pic: id }; pick(); } }, name));
    const styleName = h('b', {}), colorName = h('b', {});
    const styles = choices.map((s) => ({ s, b: h('button', { role: 'radio', 'aria-label': s.name, onclick: () => { cover = { ...cover, style: s.id }; draw(); } }) }));
    const chips = colors.map((p) => ({ p, b: h('button', { role: 'radio', 'aria-label': p.name, style: `--b:${p.bg};--p:${p.pop}`, onclick: () => setColor(p) }) }));
    const setColor = (c: { bg: string; pop: string }) => { cover = { ...cover, bg: c.bg, pop: c.pop }; drawAll(); };
    const picture = (style: string, width: number) => coverCanvas(paint({ bg: cover.bg, pop: cover.pop, style, title: shown() }), width);

    const draw = () => {
      const style = cover.style!;
      preview.replaceChildren(h('span', { class: 'cover' }, picture(style, 600)));
      for (const { s, b } of styles) b.setAttribute('aria-checked', String(s.id === style));
      styleName.textContent = choices.find((s) => s.id === style)!.name;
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
        h('div', { class: 'cover-pics', role: 'radiogroup', 'aria-label': '그림' }, ...pics),
        h('div', { class: 'pick-label' }, '디자인', styleName),
        h('div', { class: 'cover-styles', role: 'radiogroup', 'aria-label': '디자인' }, ...styles.map((x) => x.b)),
        h('div', { class: 'pick-label' }, '색', colorName),
        h('div', { class: 'cover-colors', role: 'radiogroup', 'aria-label': '색' }, ...chips.map((x) => x.b), own),
        h('button', { class: 'wide primary', onclick: () => void ui.save({ title: shown(), cover }) }, '이 표지로 하기'))),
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
    const box = h('div', { class: 'crop-box' });
    // 세로로 긴 사진도 아래 버튼이 보이게 화면 높이의 반쯤으로 줄인다
    const frame = h('div', { class: 'crop', 'data-testid': 'crop', style: `width:min(100%, ${(50 * photo.width) / photo.height}vh)` }, photo, box);
    const place = () => {
      const a = cropArea(photo.width, photo.height, cx, cy, scale);
      // 가장자리에 닿으면 거기서 멈춘 자리를 기억해, 되돌릴 때 바로 따라오게 한다
      cx = (a.x + a.w / 2) / photo.width;
      cy = (a.y + a.h / 2) / photo.height;
      Object.assign(box.style, { left: `${(100 * a.x) / photo.width}%`, top: `${(100 * a.y) / photo.height}%`, width: `${(100 * a.w) / photo.width}%`, height: `${(100 * a.h) / photo.height}%` });
      return a;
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
      const { bg, pop, art, clear } = coverArt(straightened(photo, a));
      // 색면으로 줄이면 못 알아볼 사진은 색만 가져오고, 제목에 맞춘 그림이나 제목만 쓴다
      cover = { bg, pop, photo: { bg, pop }, ...(art ? { art } : {}), pic: art && clear ? 'photo' : motifOf(shown()) ? 'title' : 'none' };
      pick();
    } }, '표지 후보 만들기');

    place();
    ui.screen(
      h('header', {}, ui.backButton(back), h('h1', {}, '표지 찍기')),
      frame,
      h('label', { class: 'field-label' }, '네모를 책에 대충 맞춰 주세요. 삐뚤어진 건 알아서 펴 드려요', size),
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

/** 네모 근처에서 책의 테두리를 찾아 반듯하게 편다. 못 찾은 변은 네모를 그대로 쓴다 */
function straightened(photo: HTMLCanvasElement, a: { x: number; y: number; w: number; h: number }): Uint8ClampedArray {
  const k = 400 / Math.max(photo.width, photo.height); // 테두리는 작은 그림에서 찾아야 종이 결에 속지 않는다
  const small = h('canvas', { width: String(Math.round(photo.width * k)), height: String(Math.round(photo.height * k)) });
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, small.width, small.height);
  const { quad } = findBook(ctx.getImageData(0, 0, small.width, small.height), { x: a.x * k, y: a.y * k, w: a.w * k, h: a.h * k });
  const [p, q, r, s] = quad.map((c) => ({ x: c.x / k, y: c.y / k })) as [Point, Point, Point, Point];
  return flattenQuad(photo.getContext('2d')!.getImageData(0, 0, photo.width, photo.height), [p, q, r, s], PHOTO_W, PHOTO_H);
}
