// 책 표지: 사진을 네 덩어리 색면으로 단순하게 바꾸고, 색 조합을 입힌다. 픽셀·색 계산만 한다.
// 표지 사진은 저장하지 않는다 (N1). 단순하게 바꾼 색면 지도만 문서에 남긴다.

/** 색면 지도의 한 변 크기 */
export const ART = 360;

/** 표지 후보. 같은 색면 지도를 서로 다르게 배치한다 */
export const COVER_STYLES = [
  { id: 'flat', name: '색면' },
  { id: 'full', name: '꽉 찬 그림' },
  { id: 'window', name: '둥근 창' },
  { id: 'pattern', name: '반복 무늬' },
  { id: 'dots', name: '망점' },
  { id: 'title', name: '큰 제목' },
] as const;
export type CoverStyle = (typeof COVER_STYLES)[number]['id'];

export interface Cover {
  /** 바탕색·포인트색 (#rrggbb). 글자색과 중간색은 바탕에서 계산한다 */
  bg: string;
  pop: string;
  /** 색면 지도 (ART×ART, 칸마다 0 바탕·1 중간·2 글자색·3 포인트). 없으면 기본 그림 */
  art?: string;
  /** 표지 디자인. 없으면 '색면' (디자인을 고를 수 있기 전에 만든 표지) */
  style?: CoverStyle;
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
 * 사진 위의 네모. 책처럼 세로로 긴 5:7이고, 위 2/7은 제목 자리라 그림으로 쓰지 않는다.
 * cx·cy는 가운데(0~1), scale은 사진에 들어가는 가장 큰 네모에 대한 비율.
 */
export function cropArea(width: number, height: number, cx: number, cy: number, scale: number) {
  const h = scale * Math.min(height, width * 1.4), w = h / 1.4;
  const x = Math.max(0, Math.min(width - w, cx * width - w / 2)), y = Math.max(0, Math.min(height - h, cy * height - h / 2));
  return { x, y, w, h, art: { x, y: y + h - w, size: w } };
}

const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;
const nearest = (p: ArrayLike<number>, centers: RGB[]) => centers.reduce((m, c, i) => (dist(p, c) < dist(p, centers[m]!) ? i : m), 0);
const saturation = (c: RGB) => Math.max(...c) - Math.min(...c);

/** 표지 그림(ART×ART RGBA) → 색면 지도 + 사진 속 두 색 */
export function simplify(rgba: ArrayLike<number>): { map: Uint8Array; bg: string; pop: string } {
  const at = (x: number, y: number): RGB => { const k = (y * ART + x) * 4; return [rgba[k]!, rgba[k + 1]!, rgba[k + 2]!]; };
  const pts: RGB[] = [];
  for (let y = 3; y < ART; y += 6) for (let x = 3; x < ART; x += 6) pts.push(at(x, y));

  // 비슷한 색끼리 네 덩어리로 묶기
  const centers: RGB[] = [pts[0]!];
  while (centers.length < 4) {
    const gap = (p: RGB) => Math.min(...centers.map((c) => dist(p, c)));
    centers.push(pts.reduce((m, p) => (gap(p) > gap(m) ? p : m)));
  }
  let count = [0, 0, 0, 0];
  for (let round = 0; round < 12; round++) {
    const sum = centers.map(() => [0, 0, 0]);
    count = [0, 0, 0, 0];
    for (const p of pts) {
      const c = nearest(p, centers);
      count[c]!++;
      for (let i = 0; i < 3; i++) sum[c]![i]! += p[i]!;
    }
    sum.forEach((s, c) => { if (count[c]) centers[c] = s.map((v) => v / count[c]!) as RGB; });
  }

  // 위쪽 가장자리에 가장 많은 색 = 바탕 (제목 칸과 이어지게). 남은 색 중 또렷한 색 = 포인트
  const top = [0, 0, 0, 0];
  for (let x = 0; x < ART; x += 3) top[nearest(at(x, 3), centers)]!++;
  const bg = top.indexOf(Math.max(...top));
  const rest = [0, 1, 2, 3].filter((c) => c !== bg);
  const strength = (c: number) => saturation(centers[c]!) * Math.sqrt(count[c]!);
  const pop = rest.reduce((m, c) => (strength(c) > strength(m) ? c : m));
  const [far, near] = rest.filter((c) => c !== pop).sort((a, b) => dist(centers[b]!, centers[bg]!) - dist(centers[a]!, centers[bg]!));
  const role = [0, 0, 0, 0];
  role[pop] = 3; role[far!] = 2; role[near!] = 1;

  let map = new Uint8Array(ART * ART);
  for (let y = 0; y < ART; y++) for (let x = 0; x < ART; x++) map[y * ART + x] = role[nearest(at(x, y), centers)]!;
  // 색 경계에 생기는 얇은 띠를 주변에서 가장 많은 색으로 덮는다
  for (let round = 0; round < 2; round++) map = smooth(map);

  const vivid = (c: RGB) => { const m = (c[0] + c[1] + c[2]) / 3; return toHex(c.map((v) => m + (v - m) * 1.35) as RGB); };
  return { map, bg: vivid(centers[bg]!), pop: vivid(centers[pop]!) };
}

function smooth(map: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(map.length);
  for (let y = 0; y < ART; y++)
    for (let x = 0; x < ART; x++) {
      const votes = [0, 0, 0, 0];
      for (let v = y - 6; v <= y + 6; v++)
        for (let u = x - 6; u <= x + 6; u++) if (u >= 0 && v >= 0 && u < ART && v < ART) votes[map[v * ART + u]!]!++;
      out[y * ART + x] = votes.indexOf(Math.max(...votes));
    }
  return out;
}

/** 저장용: 네 칸을 1바이트에 담아 글자로 (약 43KB) */
export function packArt(map: Uint8Array): string {
  let s = '';
  for (let i = 0; i < map.length; i += 4) s += String.fromCharCode(map[i]! | (map[i + 1]! << 2) | (map[i + 2]! << 4) | (map[i + 3]! << 6));
  return btoa(s);
}

export function unpackArt(art: string): Uint8Array {
  const s = atob(art), map = new Uint8Array(s.length * 4);
  for (let i = 0; i < s.length; i++) for (let j = 0; j < 4; j++) map[i * 4 + j] = (s.charCodeAt(i) >> (j * 2)) & 3;
  return map;
}
