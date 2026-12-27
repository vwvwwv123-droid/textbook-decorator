// 칸 목록 → 테마 입힌 화면 (F5) + 워터마크 (F7)
import { getTheme, splitHeadingNumber, type ThemeId } from '../domain/themes';
import type { Block, Explanation } from '../domain/types';
import { encodeHidden } from '../domain/watermark';
import { h } from './dom';

export interface RenderOptions {
  watermark: string; // 보이는 워터마크 글
  hiddenId: string; // 숨은 워터마크 (기기번호)
  explanations?: Explanation[]; // 해설 상자 (F9, 원문 아님)
}

export function renderBlocks(blocks: Block[], opt: RenderOptions): HTMLElement {
  const root = h('article', { class: 'doc' });

  let hiddenPlaced = false;
  const explainAfter = new Map<number, string[]>();
  for (const x of opt.explanations ?? []) explainAfter.set(x.afterBlock, [...(explainAfter.get(x.afterBlock) ?? []), x.text]);
  for (const [i, b] of blocks.entries()) {
    switch (b.kind) {
      case 'heading': {
        const { num, title } = splitHeadingNumber(b.text);
        const tag = b.level === 1 ? 'h1' : b.level === 2 ? 'h2' : 'h3';
        root.append(h(tag, { class: 'th' }, num ? h('span', { class: 'num' }, num) : null, title));
        break;
      }
      case 'paragraph': {
        const text = hiddenPlaced ? b.text : b.text + encodeHidden(opt.hiddenId);
        hiddenPlaced = true;
        root.append(h('p', {}, text));
        break;
      }
      case 'code': root.append(h('pre', {}, b.text)); break;
      case 'math': root.append(h('div', { class: 'math' }, b.text)); break;
      case 'note': root.append(h('div', { class: 'note' }, h('b', {}, b.title), h('p', {}, b.text))); break;
      case 'figure': {
        const fig = h('p', { class: b.image ? 'pic' : 'fig' }, b.caption);
        if (b.image) {
          const url = URL.createObjectURL(b.image);
          const img = h('img', { src: url, alt: '책 속 그림' });
          img.addEventListener('load', () => URL.revokeObjectURL(url));
          fig.append(img);
        }
        root.append(fig);
        break;
      } // "[그림]" 표시는 CSS로 (원문 대조에 안 섞이게)
    }
    for (const text of explainAfter.get(i) ?? []) root.append(h('aside', { class: 'explain' }, text));
  }
  root.append(h('div', { class: 'wm-foot' }, opt.watermark));
  return root;
}

/** 테마의 색·글꼴을 종이에 입힌다 */
export function applyTheme(paper: HTMLElement, id: ThemeId): void {
  const theme = getTheme(id);
  paper.dataset.theme = theme.id;
  for (const [k, v] of Object.entries(theme.vars)) paper.style.setProperty(k, v);
}

/** 종이마다 깔리는 흐린 글자 */
export const watermark = (text: string) => h('div', { class: 'wm', 'aria-hidden': 'true', style: `background-image:url("${watermarkTile(text)}")` });

/** 비스듬한 워터마크 글자 한 칸 (SVG). 배경으로 반복해서 깐다 */
export function watermarkTile(text: string): string {
  const esc = text.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="220"><text x="180" y="120" text-anchor="middle" transform="rotate(-24 180 110)" font-family="sans-serif" font-size="15" fill="#888">${esc}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** 화면에 실제로 보이는 본문 글자 (워터마크·해설 제외). 칸마다 줄을 바꾼다 */
export function shownText(doc: HTMLElement): string {
  return [...doc.children]
    .filter((el) => !el.classList.contains('wm-foot') && !el.classList.contains('explain'))
    .map((el) => el.textContent ?? '')
    .join('\n');
}
