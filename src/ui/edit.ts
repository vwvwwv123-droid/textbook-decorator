// 글자 고치기: 교재 사진과 견주며 한 문장씩 고친다 (B1·B2)
import { verify } from '../domain/verify';
import type { Doc } from '../domain/types';
import { pageOfBlock } from '../domain/book';
import { h } from './dom';
import { openSheet } from './sheet';

export interface EditActions {
  /** 저장하고 책을 다시 연다. text가 null이면 읽은 그대로 되돌린다 */
  edit: (block: string, piece: number, text: string | null, place: string) => void;
}

/** 교재 사진. 누르면 그 자리를 크게 본다. at: 처음 보여 줄 높이 (0~1) */
function photoBox(photo: Blob, at: number): HTMLElement {
  const url = URL.createObjectURL(photo);
  const img = h('img', { src: url, alt: '교재 사진. 누르면 크게 보여요' });
  const box = h('div', { class: 'photo', tabindex: '0', role: 'group', 'aria-label': '교재 사진' }, img);
  img.addEventListener('load', () => { URL.revokeObjectURL(url); box.scrollTop = img.clientHeight * at - box.clientHeight / 2; });
  img.addEventListener('click', (e) => {
    const x = e.offsetX / img.clientWidth, y = e.offsetY / img.clientHeight;
    box.classList.toggle('zoom');
    box.scrollTo(img.clientWidth * x - box.clientWidth / 2, img.clientHeight * y - box.clientHeight / 2);
  });
  return box;
}

/** 이 칸이 쪽의 어디쯤인지. 줄 위치를 저장하지 않으므로 글자 수로 어림한다 */
function heightOf(doc: Doc, block: string): number {
  const page = pageOfBlock(block), blocks = doc.blocks.filter((b) => pageOfBlock(b.id) === page);
  const size = (b: Doc['blocks'][number]) => ('text' in b ? b.text.length : 0) + 20;
  const i = blocks.findIndex((b) => b.id === block), sum = (list: typeof blocks) => list.reduce((n, b) => n + size(b), 0);
  return i < 0 ? 0 : (sum(blocks.slice(0, i)) + size(blocks[i]!) / 2) / sum(blocks);
}

export function openPhotoSheet(doc: Doc, block: string): void {
  const found = doc.photos.get(pageOfBlock(block));
  if (found) openSheet(`${found.order}쪽 사진`, () => [photoBox(found.photo, 0), h('p', { class: 'muted' }, '사진을 누르면 크게 보여요.')], 'reading tall');
}

export function openEditSheet(doc: Doc, block: string, piece: number, text: string, place: string, act: EditActions): void {
  const before = doc.edits.find((e) => e.id === block)?.before;
  const found = doc.photos.get(pageOfBlock(block));
  openSheet('글자 고치기', (close) => {
    const input = h('textarea', { class: 'field', 'aria-label': '고칠 글자', rows: String(Math.min(6, Math.ceil(text.length / 22) + 1)) });
    input.value = text;
    const done = (next: string | null) => { close(); act.edit(block, piece, next, place); };
    return [
      found ? photoBox(found.photo, heightOf(doc, block)) : null,
      input,
      h('p', { class: 'muted' }, '모두 지우고 저장하면 이 문장이 빠져요.'),
      h('button', { class: 'wide primary', onclick: () => { if (input.value === text) close(); else done(input.value); } }, '저장'),
      before === undefined ? null : h('p', { class: 'muted' }, `원래 글자: ${before}`),
      before === undefined ? null : h('button', { class: 'wide', onclick: () => done(null) }, '원래 글자로 되돌리기'),
    ];
  }, 'reading tall');
}

/** 고친 곳 모아 보기. 통째로 뺀 문장은 책에 안 보여서 여기서만 되돌릴 수 있다 */
export function openEditsSheet(doc: Doc, place: string, act: EditActions): void {
  openSheet('고친 곳', (close) => doc.edits.map((e) => {
    const r = verify(e.before, e.after), changes = r.ok ? [] : r.changes;
    return h('div', { class: 'edited' },
      ...(changes.length ? changes.flatMap((c) => [c.original ? h('del', {}, c.original) : null, c.shown ? h('ins', {}, c.shown) : null]).filter((x) => x !== null) : [h('span', {}, '띄어쓰기만 고쳤어요: ' + e.after)]),
      h('button', { onclick: () => { close(); act.edit(e.id, 0, null, place); } }, '되돌리기'));
  }), 'reading');
}
