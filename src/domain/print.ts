// 표지 사진을 인쇄물처럼 다시 그린다: 윤곽은 지키고 잔무늬만 지운 색면(최대 8색) + 선.
// 픽셀 계산만 한다. 사진은 저장하지 않고 이 결과만 남긴다 (N1).

/** 다시 그린 그림의 크기 (책 비율 5:7) */
export const PRINT_W = 420, PRINT_H = 588;
const N = PRINT_W * PRINT_H;

export interface Print {
  /** 칸마다 색 번호 0~7, 선이 지나면 +8. 두 칸을 1바이트에 담은 글자 */
  data: string;
  /** 색 번호 순서의 원본 색. 어두운 색부터 */
  colors: string[];
}
export interface PrintPixels { tone: Uint8Array; line: Uint8Array }

type RGB = [number, number, number];
const toHex = (c: ArrayLike<number>) => '#' + [0, 1, 2].map((i) => Math.round(Math.min(255, Math.max(0, c[i]!))).toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const light = (c: ArrayLike<number>) => 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!;
const chroma = (c: ArrayLike<number>) => Math.max(c[0]!, c[1]!, c[2]!) - Math.min(c[0]!, c[1]!, c[2]!);
const mix = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): RGB => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * k) as RGB;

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
const split = (r: number, g: number, b: number): RGB => { const y = 0.299 * r + 0.587 * g + 0.114 * b; return [y, (r - y) * 0.9, (b - y) * 0.75]; };
const gap = (a: ArrayLike<number>, b: ArrayLike<number>) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;

function groups(px: Float32Array, k: number): RGB[] {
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

/** 작은 티끌을 둘레에서 가장 많은 색으로 메운다 */
function clean(tone: Uint8Array, smallest: number): void {
  const seen = new Uint8Array(N), stack = new Int32Array(N);
  for (let start = 0; start < N; start++) {
    if (seen[start]) continue;
    const color = tone[start]!, votes = new Uint32Array(8);
    let top = 1, count = 0;
    stack[0] = start; seen[start] = 1;
    const spot: number[] = [];
    while (top) {
      const i = stack[--top]!, x = i % PRINT_W;
      if (count++ < smallest) spot.push(i);
      for (const j of [x ? i - 1 : -1, x < PRINT_W - 1 ? i + 1 : -1, i - PRINT_W, i + PRINT_W]) {
        if (j < 0 || j >= N) continue;
        if (tone[j] !== color) votes[tone[j]!]!++;
        else if (!seen[j]) { seen[j] = 1; stack[top++] = j; }
      }
    }
    if (count < smallest) { const to = votes.indexOf(Math.max(...votes)); for (const i of spot) tone[i] = to; }
  }
}

function blur(src: Float32Array, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  let a = src;
  for (const [step, size] of [[1, PRINT_W], [PRINT_W, PRINT_H]] as const) {
    const b = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const at = step === 1 ? i % PRINT_W : (i / PRINT_W) | 0;
      let s = 0, t = 0;
      for (let d = -r; d <= r; d++) if (at + d >= 0 && at + d < size) { s += a[i + d * step]! * w[d + r]!; t += w[d + r]!; }
      b[i] = s / t;
    }
    a = b;
  }
  return a;
}

/** 사진(PRINT_W×PRINT_H RGBA) → 색면과 선 */
export function redraw(rgba: ArrayLike<number>): PrintPixels & { colors: string[] } {
  const flat = flatten(stretch(rgba), 3, 4, 34);
  const centers = groups(flat, 8);
  const tone = new Uint8Array(N), gray = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const p = split(flat[i * 3]!, flat[i * 3 + 1]!, flat[i * 3 + 2]!);
    let m = 0;
    for (let c = 1; c < centers.length; c++) if (gap(p, centers[c]!) < gap(p, centers[m]!)) m = c;
    tone[i] = m;
    gray[i] = p[0];
  }
  clean(tone, 14);

  // 굵기가 다른 두 번 흐리기의 차이 = 선
  const fine = blur(gray, 0.9), wide = blur(gray, 2.4), line = new Uint8Array(N);
  for (let i = 0; i < N; i++) line[i] = fine[i]! - wide[i]! < -5.5 ? 1 : 0;

  // 색은 그 자리의 실제 평균. 번호는 어두운 색부터
  const sum = centers.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) { const s = sum[tone[i]!]!; for (let c = 0; c < 3; c++) s[c]! += flat[i * 3 + c]!; s[3]!++; }
  const used = sum.map((s, id) => ({ id, n: s[3]!, c: s[3] ? [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!] : [0, 0, 0] })).filter((x) => x.n).sort((a, b) => light(a.c) - light(b.c));
  const order = new Uint8Array(8);
  used.forEach((x, i) => { order[x.id] = i; });
  for (let i = 0; i < N; i++) tone[i] = order[tone[i]!]!;
  const vivid = (c: number[]) => { const y = light(c); return toHex(c.map((v) => y + (v - y) * 1.25)); };
  return { tone, line, colors: used.map((x) => vivid(x.c)) };
}

/** 그림에서 표지 바탕색(가장 넓은 색)과 포인트색(또렷하고 바탕과 다른 색)을 고른다 */
export function mainColors(tone: Uint8Array, colors: string[]): { bg: string; pop: string } {
  const count = colors.map(() => 0);
  for (const t of tone) count[t]!++;
  const c = colors.map(fromHex), bg = count.indexOf(Math.max(...count));
  const score = (i: number) => (chroma(c[i]!) + 12) ** 1.6 * count[i]! ** 0.4 * Math.min(1, Math.sqrt(gap(c[i]!, c[bg]!)) / 110);
  const rest = colors.map((_, i) => i).filter((i) => i !== bg);
  return { bg: colors[bg]!, pop: rest.length ? colors[rest.reduce((m, i) => (score(i) > score(m) ? i : m))]! : '#ffffff' };
}

/** 고른 두 색으로 다시 칠하기: 어두운 곳부터 짙은 색 → 두 색 → 밝은 색으로 이어 준다 */
export function tint(colors: string[], choice: { bg: string; pop: string }): string[] {
  const [a, b] = [fromHex(choice.bg), fromHex(choice.pop)].sort((x, y) => light(x) - light(y)) as [RGB, RGB];
  // 두 색을 바로 섞으면 (파랑+노랑처럼) 칙칙해져서, 사이는 각 색을 조금 밝게·어둡게 한 것으로 채운다
  const stops: [number, RGB][] = [[0, mix(a, [16, 17, 22], 0.82)], [0.38, a], [0.56, mix(a, [255, 255, 255], 0.3)], [0.561, mix(b, [16, 17, 22], 0.12)], [0.72, b], [1, mix(b, [255, 255, 255], 0.86)]];
  const y = colors.map((c) => light(fromHex(c))), lo = Math.min(...y), hi = Math.max(...y, lo + 1);
  return y.map((v, i) => {
    // 밝기와 순서를 반씩 섞어, 비슷한 밝기의 색도 구분되게 한다
    const t = ((v - lo) / (hi - lo) + (colors.length > 1 ? i / (colors.length - 1) : 0)) / 2;
    const k = stops.findIndex((s) => s[0] >= t), [t1, c1] = stops[Math.max(1, k)]!, [t0, c0] = stops[Math.max(1, k) - 1]!;
    return toHex(mix(c0, c1, (t - t0) / (t1 - t0)));
  });
}

/** 선 그림·망점에 쓰는 종이색과 잉크색 */
export function paperAndInk(c: { bg: string; pop: string }): { paper: string; ink: string } {
  const [dark, pale] = [fromHex(c.bg), fromHex(c.pop)].sort((x, y) => light(x) - light(y)) as [RGB, RGB];
  return { paper: toHex(mix(pale, [255, 253, 247], 0.8)), ink: toHex(mix(dark, [16, 17, 22], 0.72)) };
}

export function packPrint(p: PrintPixels & { colors: string[] }): Print {
  let s = '';
  for (let i = 0; i < N; i += 2) s += String.fromCharCode(p.tone[i]! | (p.line[i]! << 3) | (p.tone[i + 1]! << 4) | (p.line[i + 1]! << 7));
  return { data: btoa(s), colors: p.colors };
}

export function unpackPrint(p: Print): PrintPixels {
  const s = atob(p.data), tone = new Uint8Array(N), line = new Uint8Array(N);
  for (let i = 0; i < s.length; i++) {
    const v = s.charCodeAt(i);
    tone[i * 2] = v & 7; line[i * 2] = (v >> 3) & 1; tone[i * 2 + 1] = (v >> 4) & 7; line[i * 2 + 1] = v >> 7;
  }
  return { tone, line };
}
