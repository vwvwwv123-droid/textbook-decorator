// 책 표지의 디자인·색·제목 규칙. 사진을 단순한 그림으로 바꾸는 일은 art.ts가 한다.
import type { Print } from './print';

/** 기본 그림(색면 지도)의 한 변 크기 */
export const ART = 360;

/** 2026-12-23에 잠깐 쓴 방식(print)으로 만든 표지의 디자인. 새로 만들지는 않는다 */
export const PHOTO_STYLES = [
  { id: 'poster', name: '포스터' },
  { id: 'line', name: '선 그림' },
  { id: 'print', name: '망점 인쇄' },
  { id: 'band', name: '띠지' },
  { id: 'frame', name: '액자' },
  { id: 'headline', name: '큰 제목' },
] as const;
/** 그림이 있는 표지. 그림 하나를 서로 다르게 배치한다 */
export const SHAPE_STYLES = [
  { id: 'flat', name: '색면' },
  { id: 'full', name: '꽉 찬 그림' },
  { id: 'window', name: '둥근 창' },
  { id: 'pattern', name: '반복 무늬' },
  { id: 'dots', name: '망점' },
  { id: 'title', name: '큰 제목' },
] as const;
/** 그림 없이 제목과 색만 쓰는 표지 */
export const PLAIN_STYLES = [
  { id: 'half', name: '두 색' },
  { id: 'rule', name: '가는 선' },
  { id: 'belt', name: '색 띠' },
  { id: 'corner', name: '모서리' },
  { id: 'label', name: '이름표' },
  { id: 'big', name: '큰 글씨' },
] as const;
export type PlainStyle = (typeof PLAIN_STYLES)[number]['id'];
export type PhotoStyle = (typeof PHOTO_STYLES)[number]['id'];
export type ShapeStyle = (typeof SHAPE_STYLES)[number]['id'];

export type Pic = 'photo' | 'title' | 'none';

export interface Cover {
  /** 바탕색·포인트색 (#rrggbb). 글자색과 중간색은 바탕에서 계산한다 */
  bg: string;
  pop: string;
  /** 무엇을 그릴지: 사진에서 만든 그림, 제목에 맞춘 그림, 그림 없음 */
  pic?: Pic;
  /** 2026-12-23에 잠깐 쓴 방식으로 다시 그린 사진. 이미 만든 표지를 보여 줄 때만 쓴다 */
  print?: Print;
  /** 사진에서 만든 색면 그림 (ART×ART, 칸마다 0 바탕·1 중간·2 글자색·3 포인트) */
  art?: string;
  style?: PhotoStyle | ShapeStyle | PlainStyle;
  /** 사진에서 뽑은 색. 나중에 "원본 색"으로 되돌릴 때 쓴다 */
  photo?: { bg: string; pop: string };
}

export const PALETTES: readonly { name: string; bg: string; pop: string }[] = [
  { name: '파랑', bg: '#2447e6', pop: '#ffdd33' },
  { name: '토마토', bg: '#f0432b', pop: '#ffd0dd' },
  { name: '노랑', bg: '#ffd21f', pop: '#f0432b' },
  { name: '분홍', bg: '#ffb3cf', pop: '#2447e6' },
  { name: '초록', bg: '#0f8a6d', pop: '#ffd21f' },
  { name: '검정', bg: '#17181c', pop: '#ff7a45' },
  { name: '하늘', bg: '#a9d8ff', pop: '#e8336d' },
];

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const WHITE: RGB = [255, 255, 255], INK: RGB = [23, 24, 28];

function luminance(c: RGB): number {
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 색면 지도 번호 순서의 네 색: 바탕, 중간, 글자색, 포인트 */
export function coverColors(c: { bg: string; pop: string }): [string, string, string, string] {
  const bg = rgb(c.bg);
  const ink = 1.05 / (luminance(bg) + 0.05) > 3.4 ? WHITE : INK; // 큰 제목이 읽히는 쪽
  return [c.bg, toHex(bg.map((v, i) => v + (ink[i]! - v) * 0.42) as RGB), toHex(ink), c.pop];
}

const mix = (a: string, b: RGB, k: number) => toHex(rgb(a).map((v, i) => v + (b[i]! - v) * k) as RGB);

/** 두 색의 밝기 차이 (1이면 같음) */
export function contrast(a: string, b: string): number {
  const x = luminance(rgb(a)), y = luminance(rgb(b));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** 고를 수 있는 색: 사진에서 뽑은 색으로 만든 네 가지 + 준비된 조합 */
export function colorChoices(photo?: { bg: string; pop: string }): { name: string; bg: string; pop: string }[] {
  if (!photo) return [...PALETTES];
  const { bg, pop } = photo;
  return [
    { name: '원본 색', bg, pop },
    { name: '원본 바꿔서', bg: pop, pop: bg },
    { name: '원본 연하게', bg: mix(bg, WHITE, 0.76), pop: bg },
    { name: '원본 어둡게', bg: mix(bg, INK, 0.72), pop },
    ...PALETTES,
  ];
}

/** 표지를 안 만든 문서: 문서마다 늘 같은 색·그림이 나오게 id로 고른다 */
export function defaultCover(id: string): { bg: string; pop: string; shape: number } {
  let n = 0;
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const p = PALETTES[n % PALETTES.length]!;
  return { bg: p.bg, pop: p.pop, shape: Math.floor(n / PALETTES.length) % 4 };
}

/** 제목에 들어 있는 말로 고르는 그림. 위에서부터 먼저 맞는 것을 쓴다 */
const MOTIFS = [
  ['database', /데이터\s*베이스|데이터\s*중심|sql|database|\bdb\b/i],
  ['network', /네트워크|통신|분산|자료\s*구조|알고리즘|인공지능|머신러닝|딥러닝|해싱|network|algorithm|hashing|distributed/i],
  ['code', /컴퓨터|프로그래밍|프로그램|코딩|코드|파이썬|자바|운영\s*체제|소프트웨어|개발자|리눅스|python|java|code|coding|programming|software|linux|system/i],
  ['speech', /영어|영문법|회화|토익|토플|단어|어휘|국어|일본어|중국어|독일어|프랑스어|스페인어|한자|언어|말하기|english|toeic|toefl|grammar/i],
  ['math', /수학|미적분|기하|대수|확률|math|calculus|algebra/i],
  ['chart', /통계|경제|경영|회계|재무|투자|주식|마케팅|데이터|statistics|econom|business|data/i],
  ['flask', /화학|실험|약학|chemistry/i],
  ['atom', /물리|과학|양자|우주|천문|physics|science/i],
  ['leaf', /생물|생명|식물|환경|생태|자연|농업|원예|biology|nature/i],
  ['heart', /심리|의학|간호|건강|해부|생리학|상담|사랑|psychology|medical|health/i],
  ['temple', /역사|한국사|세계사|철학|고대|문명|법학|헌법|민법|형법|행정|정치|history|philosophy|\blaw\b/i],
  ['globe', /지리|여행|세계|지구|travel|world|geography/i],
  ['music', /음악|피아노|기타\s*(연주|교본)|작곡|노래|화성학|music|piano/i],
  ['design', /디자인|미술|그림|드로잉|색채|예술|사진|design|drawing|\bart\b/i],
  ['pot', /요리|조리|제과|제빵|음식|식품|레시피|cook|recipe/i],
  ['gear', /공학|기계|전기|전자|회로|자동차|건축|토목|engineering|machine/i],
  ['book', /소설|문학|에세이|시집|글쓰기|독서|동화|novel|literature|writing/i],
] as const;
export type Motif = (typeof MOTIFS)[number][0];

export const motifOf = (title: string): Motif | null => MOTIFS.find(([, word]) => word.test(title))?.[0] ?? null;

/** 이 책의 표지에 무엇을 그릴지. 사진도 맞는 그림도 없으면 제목만 쓴다 */
export function picOf(cover: Cover | undefined, title: string): Pic {
  if (cover?.pic) return cover.pic;
  if (cover?.print || cover?.art) return 'photo';
  return cover || motifOf(title) ? 'title' : 'none'; // 전에 디자인만 고른 표지는 그림이 있었다
}

/** 고를 수 있는 디자인 */
export const stylesFor = (cover: Cover | undefined, pic: Pic) => (pic === 'none' ? PLAIN_STYLES : pic === 'photo' && cover?.print ? PHOTO_STYLES : SHAPE_STYLES);

/** 제목을 표지 폭에 맞게 줄로 나눈다. 글자는 빼거나 바꾸지 않는다 */
export function titleLines(title: string): string[] {
  const words = title.trim().split(/\s+/).flatMap((w) => w.match(/.{1,10}/gu) ?? []);
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && [...last, ...w].length < 7) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  }
  return lines;
}

/** 큰 제목 디자인: 낱말마다 한 줄 */
export const wordLines = (title: string): string[] => title.trim().split(/\s+/).flatMap((w) => w.match(/.{1,8}/gu) ?? []);

/**
 * 사진 위의 네모. 책처럼 세로로 긴 5:7.
 * cx·cy는 가운데(0~1), scale은 사진에 들어가는 가장 큰 네모에 대한 비율.
 */
export function cropArea(width: number, height: number, cx: number, cy: number, scale: number) {
  const h = scale * Math.min(height, width * 1.4), w = h / 1.4;
  const x = Math.max(0, Math.min(width - w, cx * width - w / 2)), y = Math.max(0, Math.min(height - h, cy * height - h / 2));
  return { x, y, w, h };
}

export function unpackArt(art: string): Uint8Array {
  const s = atob(art), map = new Uint8Array(s.length * 4);
  for (let i = 0; i < s.length; i++) for (let j = 0; j < 4; j++) map[i * 4 + j] = (s.charCodeAt(i) >> (j * 2)) & 3;
  return map;
}
