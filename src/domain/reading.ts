// 읽기 화면 규칙: 부분(장) 나누기, 문장 나누기, 목차, 색. 글자는 절대 바꾸지 않는다.
import type { Block, Doc } from './types';

export interface Section { from: number; to: number; title: string }
type Parts = { blocks: Block[] } & Pick<Doc, 'chapters'>;
export interface TocItem { block: number; title: string; level: number }

/** 한 번에 그리는 칸 수. 책 전체를 한꺼번에 그리면 느려서 나눈다 */
const MAX_BLOCKS = 250;

/** 책을 부분으로 나눈다: 전자책은 장, 나머지는 가장 큰 제목마다. 너무 길면 더 자른다 */
export function splitSections(doc: Parts): Section[] {
  const { blocks } = doc;
  const headings = blocks.flatMap((b, i) => (b.kind === 'heading' ? [{ block: i, title: b.text, level: b.level }] : []));
  const top = Math.min(...headings.map((x) => x.level));
  const starts = doc.chapters?.length ? doc.chapters : headings.filter((x) => x.level === top);
  const marks = starts[0]?.block === 0 ? [...starts] : [{ block: 0, title: '' }, ...starts];
  const out: Section[] = [];
  marks.forEach((m, i) => {
    const end = marks[i + 1]?.block ?? blocks.length;
    for (let from = m.block; from < end; from += MAX_BLOCKS) out.push({ from, to: Math.min(end, from + MAX_BLOCKS), title: m.title });
  });
  return out;
}

export function toc(doc: Parts): TocItem[] {
  if (doc.chapters?.length) return doc.chapters.map((c) => ({ ...c, level: 1 }));
  return doc.blocks.flatMap((b, i) => (b.kind === 'heading' ? [{ block: i, title: b.text, level: b.level }] : []));
}

/** 문장으로 나누기. 이어 붙이면 원래 글자와 똑같다 ("3.5"처럼 뒤에 빈칸이 없으면 나누지 않는다) */
export function sentenceParts(text: string): string[] {
  return text.split(/(?<=[.?!。]["'”’)\]]?)(?=\s)/u).filter((s) => s !== '');
}

// ---- 색 ----
export const SHELF_COLORS: readonly { name: string; bg: string }[] = [
  { name: '안개', bg: '#e3e8ec' },
  { name: '세이지', bg: '#dbe4dc' },
  { name: '모래', bg: '#e9e4da' },
  { name: '라벤더', bg: '#e3e1ec' },
  { name: '흰색', bg: '#ffffff' },
  { name: '밤', bg: '#20252b' },
];

export const PAPERS = [
  { id: 'white', name: '흰색', bg: '#ffffff', ink: '#23262a', muted: '#6b7178' },
  { id: 'paper', name: '종이', bg: '#f5f0e6', ink: '#2e2a24', muted: '#716959' },
  { id: 'green', name: '연두', bg: '#e8f1e4', ink: '#24301f', muted: '#56654f' },
  { id: 'gray', name: '회색', bg: '#e4e6e8', ink: '#24282c', muted: '#5b6167' },
  { id: 'night', name: '밤', bg: '#191b1e', ink: '#c4c8cd', muted: '#8b9198' },
] as const;
export type PaperId = (typeof PAPERS)[number]['id'];

// ---- 본문 꾸미기 ----
export const FONTS = [
  { id: 'serif', name: '바탕', css: "'Gowun Batang', 'Noto Serif KR', Batang, serif" },
  { id: 'sans', name: '고딕', css: "Pretendard, 'Malgun Gothic', system-ui, sans-serif" },
  { id: 'round', name: '둥근', css: "'Gowun Dodum', 'Malgun Gothic', sans-serif" },
  { id: 'hand', name: '손글씨', css: "'Nanum Pen Script', 'Malgun Gothic', cursive" },
] as const;
/** 손글씨 글꼴은 같은 크기에서 훨씬 작게 보인다 */
export const fontScale = (font: ReaderLook['font']) => (font === 'hand' ? 1.3 : 1);
export const PATTERNS = [{ id: 'none', name: '무지' }, { id: 'line', name: '줄' }, { id: 'grid', name: '모눈' }, { id: 'dot', name: '점' }] as const;
export const HEADS = [{ id: 'plain', name: '기본' }, { id: 'bar', name: '세로줄' }, { id: 'tape', name: '테이프' }, { id: 'box', name: '색 상자' }] as const;
export const POINTS = [{ id: 'blue', name: '파랑', color: '#2447e6' }, { id: 'red', name: '빨강', color: '#c93a2a' }, { id: 'green', name: '초록', color: '#1f7a55' }, { id: 'purple', name: '보라', color: '#6d52c9' }] as const;

export interface ReaderLook {
  size: number;
  line: number;
  font: (typeof FONTS)[number]['id'];
  paper: PaperId;
  pattern: (typeof PATTERNS)[number]['id'];
  head: (typeof HEADS)[number]['id'];
  point: (typeof POINTS)[number]['id'];
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** 두 색의 밝기 대비 (1~21). 4.5 이상이면 글자가 잘 읽힌다 */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** 책장 바탕색 하나로 글자색과 선반색을 정한다 */
export function shelfLook(bg: string): { bg: string; ink: string; shelf: string } {
  const dark = '#1d2126', light = '#f1f3f5';
  const ink = contrast(bg, dark) >= contrast(bg, light) ? dark : light;
  const [a, b] = [rgb(bg), rgb(ink)];
  const shelf = '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * 0.62).toString(16).padStart(2, '0')).join('');
  return { bg, ink, shelf };
}
