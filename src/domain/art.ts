// 반듯하게 편 표지 사진 → 단순한 색면 그림.
// 글씨는 지우고, 음영은 한 색으로 합치고, 핵심 그림만 골라 정사각형 가운데에 다시 놓는다.
// 픽셀 계산만 한다. 사진은 저장하지 않고 이 결과만 남긴다 (N1).

/** 편 사진의 크기 (책 비율 5:7) */
import { ART, coverColors } from './cover';

export const PHOTO_W = 420, PHOTO_H = 588;
const PRINT_W = PHOTO_W, PRINT_H = PHOTO_H, N = PHOTO_W * PHOTO_H;

type RGB = [number, number, number];
const toHex = (c: ArrayLike<number>) => '#' + [0, 1, 2].map((i) => Math.round(Math.min(255, Math.max(0, c[i]!))).toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const light = (c: ArrayLike<number>) => 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!;
const chroma = (c: ArrayLike<number>) => Math.max(c[0]!, c[1]!, c[2]!) - Math.min(c[0]!, c[1]!, c[2]!);

/** 어둡거나 뿌연 사진을 또렷하게: 가장 어두운 1%와 밝은 1%를 양 끝으로 편다 */
function stretch(rgba: ArrayLike<number>): Float32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < N; i++) hist[Math.round(light([rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!]))]!++;
  const at = (part: number) => { let sum = 0; for (let v = 0; v < 256; v++) { sum += hist[v]!; if (sum >= N * part) return v; } return 255; };
  const lo = Math.min(at(0.01), 90), hi = Math.max(at(0.99), 150), k = 247 / (hi - lo);
  const out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, Math.max(0, (rgba[i * 4 + c]! - lo) * k + 4));
  return out;
}

/** 색 차이가 큰 경계는 두고 비슷한 색끼리만 섞는다 (가로·세로로 나눈 양방향 필터) */
function flatten(src: Float32Array, rounds: number, radius: number, range: number): Float32Array {
  const near = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * (radius / 1.6) ** 2)));
  const lut = Float32Array.from({ length: 1024 }, (_, i) => Math.exp(-((i * 0.75) ** 2) / (2 * range * range)));
  let a = src, b: Float32Array = new Float32Array(src.length);
  for (let pass = 0; pass < rounds * 2; pass++) {
    const step = pass % 2 ? PRINT_W : 1, size = pass % 2 ? PRINT_H : PRINT_W;
    for (let i = 0; i < N; i++) {
      const at = pass % 2 ? (i / PRINT_W) | 0 : i % PRINT_W, p = i * 3;
      const r = a[p]!, g = a[p + 1]!, l = a[p + 2]!;
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let d = -radius; d <= radius; d++) {
        if (at + d < 0 || at + d >= size) continue;
        const q = p + d * step * 3, qr = a[q]!, qg = a[q + 1]!, qb = a[q + 2]!;
        const w = near[d + radius]! * lut[Math.min(1023, ((Math.abs(qr - r) + Math.abs(qg - g) + Math.abs(qb - l)) / 0.75) | 0)]!;
        sr += qr * w; sg += qg * w; sb += qb * w; sw += w;
      }
      b[p] = sr / sw; b[p + 1] = sg / sw; b[p + 2] = sb / sw;
    }
    [a, b] = [b, a === src ? new Float32Array(src.length) : a];
  }
  return a;
}

// 사람 눈에 비슷한 정도로 색을 비교하려고 밝기와 색기를 나눈다
type Split = (r: number, g: number, b: number) => RGB;
const split: Split = (r, g, b) => { const y = 0.299 * r + 0.587 * g + 0.114 * b; return [y, (r - y) * 0.9, (b - y) * 0.75]; };
/** 그림용: 밝기 차이는 덜 보고 색기를 더 봐서, 같은 물건의 음영이 한 색으로 합쳐지게 한다 */
const byHue: Split = (r, g, b) => { const y = 0.299 * r + 0.587 * g + 0.114 * b; return [y * 0.72, (r - y) * 1.25, (b - y) * 1.05]; };
const gap = (a: ArrayLike<number>, b: ArrayLike<number>) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;

function groups(px: Float32Array, k: number, split: Split): RGB[] {
  const pts: RGB[] = [];
  for (let i = 0; i < N; i += 23) pts.push(split(px[i * 3]!, px[i * 3 + 1]!, px[i * 3 + 2]!));
  // 가장 흔한 밝기에서 시작해, 지금까지의 색과 멀면서 여러 점이 모인 색을 하나씩 더한다
  const centers: RGB[] = [[...pts].sort((a, b) => a[0] - b[0])[pts.length >> 1]!];
  const far = pts.map((p) => gap(p, centers[0]!));
  while (centers.length < k) {
    let best = 0, score = -1;
    for (let i = 0; i < pts.length; i += 7) {
      if (far[i]! < 150) continue;
      let s = 0;
      for (let j = 0; j < pts.length; j += 11) if (gap(pts[i]!, pts[j]!) < 500) s += Math.min(far[j]!, 9000);
      if (s > score) { score = s; best = i; }
    }
    if (score <= 0) break;
    centers.push(pts[best]!);
    pts.forEach((p, i) => { far[i] = Math.min(far[i]!, gap(p, pts[best]!)); });
  }
  for (let round = 0; round < 10; round++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let m = 0;
      for (let c = 1; c < centers.length; c++) if (gap(p, centers[c]!) < gap(p, centers[m]!)) m = c;
      const s = sum[m]!;
      s[0]! += p[0]; s[1]! += p[1]; s[2]! += p[2]; s[3]!++;
    }
    sum.forEach((s, c) => { if (s[3]) centers[c] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!]; });
  }
  return centers;
}


function assign(px: Float32Array, centers: RGB[], split: Split): Uint8Array {
  const out = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const p = split(px[i * 3]!, px[i * 3 + 1]!, px[i * 3 + 2]!);
    let m = 0;
    for (let c = 1; c < centers.length; c++) if (gap(p, centers[c]!) < gap(p, centers[m]!)) m = c;
    out[i] = m;
  }
  return out;
}

/** 덩어리 중 사진 가장자리 40칸 안에 있는 비율 */
const rimShare = (s: Spot) => s.cells.filter((i) => { const x = i % PHOTO_W, y = (i / PHOTO_W) | 0; return Math.min(x, y, PHOTO_W - 1 - x, PHOTO_H - 1 - y) < 40; }).length / s.area;

interface Spot { color: number; area: number; x0: number; y0: number; x1: number; y1: number; cells: number[] }
/** 이어진 덩어리들. same: 두 칸을 한 덩어리로 볼지 */
function spots(map: Uint8Array, w: number, h: number, same: (a: number, b: number) => boolean): Spot[] {
  const seen = new Uint8Array(map.length), out: Spot[] = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start]) continue;
    const s: Spot = { color: map[start]!, area: 0, x0: w, y0: h, x1: 0, y1: 0, cells: [start] };
    seen[start] = 1;
    for (let at = 0; at < s.cells.length; at++) {
      const i = s.cells[at]!, x = i % w, y = (i / w) | 0;
      s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < map.length && !seen[j] && same(s.color, map[j]!)) { seen[j] = 1; s.cells.push(j); }
    }
    s.area = s.cells.length;
    out.push(s);
  }
  return out;
}

/** 글씨로 보이는 칸: 같은 색에 키가 비슷한 작은 덩어리가 한 줄로 늘어선 것 */
export function findText(tone: Uint8Array): Uint8Array {
  const letters = spots(tone, PHOTO_W, PHOTO_H, (a, b) => a === b).filter((s) => {
    const w = s.x1 - s.x0 + 1, h = s.y1 - s.y0 + 1;
    return h >= 4 && h <= 92 && w <= 120 && s.area >= 8 && s.x0 > 1 && s.y0 > 1 && s.x1 < PHOTO_W - 2 && s.y1 < PHOTO_H - 2 && s.area / (w * h) > 0.1;
  }).sort((a, b) => a.x0 - b.x0);
  const parent = letters.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  for (let i = 0; i < letters.length; i++)
    for (let j = i + 1; j < letters.length; j++) {
      const a = letters[i]!, b = letters[j]!, ha = a.y1 - a.y0 + 1, hb = b.y1 - b.y0 + 1, tall = Math.max(ha, hb);
      if (b.x0 - a.x1 > 1.1 * 92) break;
      if (a.color !== b.color || tall / Math.min(ha, hb) > 2.8 || b.x0 - a.x1 > tall * 1.1) continue;
      if (Math.abs(a.y0 + a.y1 - b.y0 - b.y1) / 2 < tall * 0.42) parent[root(i)] = root(j);
    }
  const lines = new Map<number, Spot[]>();
  letters.forEach((s, i) => { const r = root(i); lines.set(r, [...(lines.get(r) ?? []), s]); });
  const mask = new Uint8Array(N);
  for (const line of lines.values()) {
    const x0 = Math.min(...line.map((s) => s.x0)), x1 = Math.max(...line.map((s) => s.x1)), y0 = Math.min(...line.map((s) => s.y0)), y1 = Math.max(...line.map((s) => s.y1));
    if (line.length < 3 || x1 - x0 < (y1 - y0) * 1.6) continue;
    for (const s of line) for (const i of s.cells) mask[i] = 1;
  }
  return grow(mask, 3);
}

function grow(mask: Uint8Array, r: number): Uint8Array {
  let a = mask;
  for (const step of [1, PHOTO_W]) {
    const b = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (a[i]) {
      const at = step === 1 ? i % PHOTO_W : (i / PHOTO_W) | 0, size = step === 1 ? PHOTO_W : PHOTO_H;
      for (let d = Math.max(-r, -at); d <= Math.min(r, size - 1 - at); d++) b[i + d * step] = 1;
    }
    a = b;
  }
  return a;
}

/** 지운 자리를 둘레 색으로 바깥쪽부터 메운다 */
function fillIn(px: Float32Array, mask: Uint8Array): void {
  let todo: number[] = [];
  for (let i = 0; i < N; i++) if (mask[i]) todo.push(i);
  const left = mask.slice();
  while (todo.length) {
    const next: number[] = [], done: [number, number, number, number][] = [];
    for (const i of todo) {
      const x = i % PHOTO_W;
      let r = 0, g = 0, b = 0, n = 0;
      for (const j of [x ? i - 1 : -1, x < PHOTO_W - 1 ? i + 1 : -1, i - PHOTO_W, i + PHOTO_W]) if (j >= 0 && j < N && !left[j]) { r += px[j * 3]!; g += px[j * 3 + 1]!; b += px[j * 3 + 2]!; n++; }
      if (n) done.push([i, r / n, g / n, b / n]); else next.push(i);
    }
    if (!done.length) return;
    for (const [i, r, g, b] of done) { px[i * 3] = r; px[i * 3 + 1] = g; px[i * 3 + 2] = b; left[i] = 0; }
    todo = next;
  }
}

/** 색마다 번지게 한 뒤 가장 짙은 색을 고른다: 울퉁불퉁한 경계가 매끈한 곡선이 된다 */
function smooth(map: Uint8Array, w: number, h: number, colors: number, sigma: number): Uint8Array {
  const r = Math.ceil(sigma * 2.4), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const best = new Float32Array(map.length).fill(-1), out = new Uint8Array(map.length);
  for (let c = 0; c < colors; c++) {
    let a: Float32Array = Float32Array.from(map, (v) => (v === c ? 1 : 0));
    for (const [step, size] of [[1, w], [w, h]] as const) {
      const b = new Float32Array(map.length);
      for (let i = 0; i < map.length; i++) {
        const at = step === 1 ? i % w : (i / w) | 0;
        let s = 0;
        for (let d = -r; d <= r; d++) s += a[i + (Math.min(size - 1, Math.max(0, at + d)) - at) * step]! * k[d + r]!;
        b[i] = s;
      }
      a = b;
    }
    for (let i = 0; i < map.length; i++) if (a[i]! > best[i]!) { best[i] = a[i]!; out[i] = c; }
  }
  return out;
}

/** 작은 덩어리를 둘레에서 가장 많은 색으로 메운다 */
function clean(map: Uint8Array, w: number, h: number, smallest: number): void {
  for (const s of spots(map, w, h, (a, b) => a === b)) {
    if (s.area >= smallest) continue;
    const votes = new Uint32Array(8);
    for (const i of s.cells) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < map.length && map[j] !== s.color) votes[map[j]!]!++; }
    const to = votes.indexOf(Math.max(...votes));
    for (const i of s.cells) map[i] = to;
  }
}

/**
 * 조명을 고르게 편다. 한 물건 안에서 밝기는 조금씩만 변하므로, 작은 변화만 모으면 빛이 기운 방향이 나온다.
 * 큰 변화는 물건의 경계라서 뺀다.
 */
export function evenLight(rgba: ArrayLike<number>): Float32Array {
  const step = 6, log = new Float32Array(N);
  for (let i = 0; i < N; i++) log[i] = Math.log(light([rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!]) + 12);
  const profile = (size: number, other: number, at: (p: number, q: number) => number) => {
    const slope = new Float32Array(size);
    for (let p = 0; p + step < size; p++) {
      let s = 0, n = 0;
      for (let q = 2; q < other; q += 5) { const d = log[at(p + step, q)]! - log[at(p, q)]!; if (Math.abs(d) < 0.05) { s += d; n++; } }
      slope[p] = n > other / 40 ? s / n / step : 0;
    }
    // 넓게 평균 내서 완만한 변화만 남긴다
    const sum = new Float32Array(size + 1);
    for (let p = 0; p < size; p++) sum[p + 1] = sum[p]! + slope[p]!;
    const out = new Float32Array(size);
    for (let p = 1; p < size; p++) { const a = Math.max(0, p - 50), b = Math.min(size, p + 50); out[p] = out[p - 1]! + (sum[b]! - sum[a]!) / (b - a); }
    const mid = out.reduce((x, y) => x + y, 0) / size;
    return out.map((v) => v - mid);
  };
  const fx = profile(PHOTO_W, PHOTO_H, (p, q) => q * PHOTO_W + p), fy = profile(PHOTO_H, PHOTO_W, (p, q) => p * PHOTO_W + q);
  const out = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const k = Math.exp(-Math.max(-0.5, Math.min(0.5, fx[i % PHOTO_W]! + fy[(i / PHOTO_W) | 0]!)));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, rgba[i * 4 + c]! * k);
  }
  return out;
}

/** 사람 눈에 한 색으로 보일 만큼 가까운 색은 합친다 */
function merge(centers: RGB[]): RGB[] {
  const out: RGB[] = [];
  for (const c of centers) if (!out.some((o) => gap(o, c) < 620)) out.push(c);
  return out;
}

/** 편 사진(PHOTO_W×PHOTO_H RGBA) → 단순한 그림. 글씨뿐인 표지면 map이 null이고 색만 준다 */
export function simplify(rgba: ArrayLike<number>): { map: Uint8Array | null; colors: string[]; kind: 'motif' | 'scene' | 'text'; lost: number; busy: number } {
  const even = evenLight(rgba), flat = flatten(stretch(even), 3, 5, 42);
  const text = findText(assign(flat, groups(flat, 8, split), split));
  fillIn(flat, text);
  const plain = flatten(flat, 2, 7, 46);
  const centers = merge(groups(plain, 6, byHue));
  let map = smooth(assign(plain, centers, byHue), PHOTO_W, PHOTO_H, centers.length, 3);
  clean(map, PHOTO_W, PHOTO_H, 320);

  // 바탕 = 넓고, 가장자리에 많은 색
  const area = centers.map(() => 0), rim = centers.map(() => 0);
  for (let i = 0; i < N; i++) { area[map[i]!]!++; const x = i % PHOTO_W, y = (i / PHOTO_W) | 0; if (x < 8 || x >= PHOTO_W - 8 || y < 8 || y >= PHOTO_H - 8) rim[map[i]!]!++; }
  const bg = area.reduce((m, _, c) => (area[c]! + rim[c]! * 8 > area[m]! + rim[m]! * 8 ? c : m), 0);

  // 얼마나 복잡한 표지인지: 색면으로 바꾸며 잃은 정도(lost)와 색 경계의 길이(busy)
  const own = centers.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) { const s = own[map[i]!]!; for (let c = 0; c < 3; c++) s[c]! += flat[i * 3 + c]!; s[3]!++; }
  let lost = 0, busy = 0;
  for (let i = 0; i < N; i++) {
    const s = own[map[i]!]!;
    if (Math.abs(flat[i * 3]! - s[0]! / s[3]!) + Math.abs(flat[i * 3 + 1]! - s[1]! / s[3]!) + Math.abs(flat[i * 3 + 2]! - s[2]! / s[3]!) > 95) lost++;
    if (i % PHOTO_W && map[i] !== map[i - 1]) busy++;
    if (i >= PHOTO_W && map[i] !== map[i - PHOTO_W]) busy++;
  }
  lost /= N; busy /= PHOTO_W + PHOTO_H;

  // 색은 그 자리의 실제 평균. 바탕을 0번으로
  const sum = centers.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) if (!text[i]) { const s = sum[map[i]!]!; for (let c = 0; c < 3; c++) s[c]! += even[i * 4 + c]!; s[3]!++; }
  const mean = sum.map((s) => [0, 1, 2].map((c) => s[c]! / Math.max(1, s[3]!)));
  const order = centers.map((_, c) => c).filter((c) => c !== bg && area[c]).sort((a, b) => light(mean[a]!) - light(mean[b]!));
  const number = new Uint8Array(8);
  order.forEach((c, i) => { number[c] = i + 1; });
  map = map.map((c) => number[c]!);
  // 실내에서 찍은 사진은 흰 종이도 회색이라, 가장 밝은 색이 흰색에 가깝게 밝힌다
  const bright = Float32Array.from({ length: Math.ceil(N / 31) }, (_, i) => light([even[i * 124]!, even[i * 124 + 1]!, even[i * 124 + 2]!])).sort();
  const gain = Math.min(1.5, Math.max(1, 248 / Math.max(1, bright[Math.floor(bright.length * 0.98)]!)));
  const vivid = (c: number[]) => { const y = light(c); return toHex(c.map((v) => (y + (v - y) * 1.15) * gain)); };
  const colors = [bg, ...order].map((c) => vivid(mean[c]!));

  // 바탕 위에 떠 있는 덩어리에서 자잘한 것·테두리 선·가장자리에 걸친 띠를 뺀다
  const things = spots(map.map((c) => (c ? 1 : 0)), PHOTO_W, PHOTO_H, (a, b) => a === b).filter((s) => s.color === 1);
  const biggest = Math.max(0, ...things.map((s) => s.area));
  const kept = things.filter((s) => {
    const w = s.x1 - s.x0 + 1, h = s.y1 - s.y0 + 1, solid = s.area / (w * h);
    const edge = s.x0 < 4 || s.y0 < 4 || s.x1 > PHOTO_W - 5 || s.y1 > PHOTO_H - 5;
    // 가장자리의 길고 얇은 띠는 덜 잘린 바닥이거나 테두리 장식이라 뺀다
    const strip = Math.min(w, h) < 9 || (edge && (Math.min(w, h) < 26 || (Math.min(w, h) < 50 && Math.max(w / PHOTO_W, h / PHOTO_H) > 0.6)));
    // 테두리 선, 또는 두 변에 걸쳐 ㄴ자로 남은 바닥: 자리는 넓은데 속이 비었다
    const ring = (edge && solid < 0.3 && rimShare(s) > 0.5) || (w > PHOTO_W * 0.75 && h > PHOTO_H * 0.75 && solid < 0.16);
    const keep = s.area > Math.max(N * 0.003, biggest * 0.05) && !strip && !ring;
    if (!keep) for (const i of s.cells) map[i] = 0;
    return keep;
  });
  const total = kept.reduce((n, s) => n + s.area, 0);
  if (total < N * 0.012) return { map: null, colors, kind: 'text', lost, busy };

  const x0 = Math.min(...kept.map((s) => s.x0)), x1 = Math.max(...kept.map((s) => s.x1)) + 1, y0 = Math.min(...kept.map((s) => s.y0)), y1 = Math.max(...kept.map((s) => s.y1)) + 1;
  const w = x1 - x0, h = y1 - y0, wide = x0 < 6 && x1 > PHOTO_W - 6;
  let scale: number, left: number, top: number, kind: 'motif' | 'scene' = 'motif'; // 그림의 (0,0)이 사진의 (left, top)
  if (total > N * 0.62 || (wide && h > PHOTO_W)) {
    // 그림이 표지를 꽉 채운다: 글씨가 적고 볼거리가 많은 정사각형을 고른다
    kind = 'scene';
    scale = PHOTO_W / ART; left = 0; top = 0;
    let best = -Infinity;
    const rows = Array.from({ length: PHOTO_H }, (_, y) => { let n = 0; for (let x = 1; x < PHOTO_W; x++) n += (map[y * PHOTO_W + x] !== map[y * PHOTO_W + x - 1] ? 1 : 0) - (text[y * PHOTO_W + x] ? 0.12 : 0); return n; });
    for (let t = 0; t <= PHOTO_H - PHOTO_W; t += 4) { const score = rows.slice(t, t + PHOTO_W).reduce((a, b) => a + b, 0); if (score > best) { best = score; top = t; } }
  } else if (wide) {
    scale = PHOTO_W / ART; left = 0; top = y1 > PHOTO_H - 6 ? y1 - PHOTO_W : (y0 + y1) / 2 - PHOTO_W / 2;
  } else {
    scale = Math.max(Math.max(w, h) / (ART * 0.74), 0.55);
    left = (x0 + x1) / 2 - (ART * scale) / 2;
    top = y1 > PHOTO_H - 6 ? y1 - ART * scale : (y0 + y1) / 2 - (ART * scale) / 2;
  }
  const out = new Uint8Array(ART * ART);
  for (let y = 0; y < ART; y++)
    for (let x = 0; x < ART; x++) {
      const sx = Math.floor(left + (x + 0.5) * scale), sy = Math.floor(top + (y + 0.5) * scale);
      if (sx >= 0 && sy >= 0 && sx < PHOTO_W && sy < PHOTO_H) out[y * ART + x] = map[sy * PHOTO_W + sx]!;
    }
  const done = smooth(out, ART, ART, colors.length, 1.8);
  clean(done, ART, ART, 90);
  return { map: done, colors, kind, lost, busy };
}

/** 포인트색: 바탕이 아닌 것 중 또렷하고 바탕과 다른 색 */
export function mainColors(map: Uint8Array | null, colors: string[]): { bg: string; pop: string } {
  const c = colors.map(fromHex), count = colors.map(() => (map ? 0 : 1));
  if (map) for (const v of map) count[v]!++;
  const score = (i: number) => (chroma(c[i]!) + 12) ** 1.4 * count[i]! ** 0.4 * Math.min(1, Math.sqrt(gap(c[i]!, c[0]!)) / 110);
  const rest = colors.map((_, i) => i).slice(1);
  return { bg: colors[0]!, pop: rest.length ? colors[rest.reduce((m, i) => (score(i) > score(m) ? i : m))]! : '#ffffff' };
}

/** 이보다 복잡한 그림은 색면으로 줄이면 얼룩이 된다. 실제 표지 11장을 눈으로 보고 정한 값 */
const TOO_BUSY = 3.5, TOO_LOST = 0.1;

/** 편 사진 → 표지 재료. art는 네 역할(0 바탕·1 중간·2 글자색·3 포인트)만 쓰는 그림, clear는 알아볼 만한지 */
export function coverArt(rgba: ArrayLike<number>): { bg: string; pop: string; art?: string; clear: boolean } {
  const { map, colors, lost, busy } = simplify(rgba);
  const main = mainColors(map, colors);
  if (!map) return { ...main, clear: false };
  const near = (a: string, b: string) => { const p = fromHex(a), q = fromHex(b); return gap(split(...p), split(...q)); };
  const [, mid, ink, pop] = coverColors(main);
  const role = colors.map((c, i) => (i === 0 ? 0 : near(c, pop) <= Math.min(near(c, mid), near(c, ink)) ? 3 : near(c, ink) < near(c, mid) ? 2 : 1));
  const roles = map.map((v) => role[v]!);
  return { ...main, art: packArt(roles), clear: busy < TOO_BUSY && lost < TOO_LOST };
}

export function packArt(map: Uint8Array): string {
  let s = '';
  for (let i = 0; i < map.length; i += 4) s += String.fromCharCode(map[i]! | (map[i + 1]! << 2) | (map[i + 2]! << 4) | (map[i + 3]! << 6));
  return btoa(s);
}
