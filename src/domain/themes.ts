// 테마 (F5): 색·글꼴·상자 모양 묶음. 글 내용은 건드리지 않는다.

export type ThemeId = 'warm' | 'pastel' | 'mono' | 'night';

export interface Theme {
  id: ThemeId;
  name: string;
  /** CSS 변수 값. 화면(.doc)에 그대로 붙인다 */
  vars: {
    '--t-page': string;
    '--t-ink': string;
    '--t-accent': string;
    '--t-on-accent': string;
    '--t-soft': string;
    '--t-code-bg': string;
    '--t-code-ink': string;
    '--t-font': string;
    '--t-radius': string;
  };
}

const SANS = "Pretendard, 'Malgun Gothic', system-ui, sans-serif";
const SERIF = "'Noto Serif KR', 'Batang', serif";

export const THEMES: readonly Theme[] = [
  { id: 'warm', name: '따뜻한 노트', vars: { '--t-page': '#fffaf3', '--t-ink': '#3b2f2a', '--t-accent': '#e4572e', '--t-on-accent': '#ffffff', '--t-soft': '#fbeee2', '--t-code-bg': '#2d2420', '--t-code-ink': '#f8e9dc', '--t-font': SANS, '--t-radius': '16px' } },
  { id: 'pastel', name: '파스텔 다이어리', vars: { '--t-page': '#fdf8ff', '--t-ink': '#3d3450', '--t-accent': '#a66bd6', '--t-on-accent': '#ffffff', '--t-soft': '#f1e6fb', '--t-code-bg': '#3a2f4d', '--t-code-ink': '#f3e9ff', '--t-font': SANS, '--t-radius': '22px' } },
  { id: 'mono', name: '미니멀', vars: { '--t-page': '#ffffff', '--t-ink': '#1d1d1f', '--t-accent': '#1d1d1f', '--t-on-accent': '#ffffff', '--t-soft': '#f2f2f2', '--t-code-bg': '#f5f5f5', '--t-code-ink': '#1d1d1f', '--t-font': SERIF, '--t-radius': '4px' } },
  { id: 'night', name: '밤 공부', vars: { '--t-page': '#1f2026', '--t-ink': '#e9e6e1', '--t-accent': '#f2b84b', '--t-on-accent': '#1f2026', '--t-soft': '#2b2d35', '--t-code-bg': '#121317', '--t-code-ink': '#f3e7c9', '--t-font': SANS, '--t-radius': '14px' } },
];

export const DEFAULT_THEME: ThemeId = 'warm';

export function getTheme(id: string | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

/** "3.5 일관된 해싱" → 번호 "3.5" + 제목 "일관된 해싱" (번호를 배지로 꾸민다). "1. 시작"의 점도 원문이라 번호에 남긴다 */
export function splitHeadingNumber(text: string): { num: string | null; title: string } {
  const m = /^(\d+(?:\.\d+)*\.?)\s+(.+)$/.exec(text.trim());
  return m ? { num: m[1]!, title: m[2]! } : { num: null, title: text.trim() };
}
