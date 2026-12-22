// 책 사진을 글자 읽기 좋은 그림으로 고친다 (무료 엔진용). 픽셀 계산만 하고 화면을 모른다.
// 순서: 조명 고르게(enhance) → 펼친 두 쪽 나누기(splitSpread) → 기울기·휘어짐 펴기(straighten)

/** 흑백 그림. 0 = 검정, 255 = 흰색 */
export interface Gray {
  w: number;
  h: number;
  data: Uint8Array | Uint8ClampedArray;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray {
  const data = new Uint8Array(w * h);
  for (let i = 0, k = 0; i < data.length; i++, k += 4) data[i] = (rgba[k]! * 77 + rgba[k + 1]! * 150 + rgba[k + 2]! * 29) >> 8;
  return { w, h, data };
}

/** 조명 고르게: 주변 종이 밝기로 나눠 종이는 흰색, 글자는 검정으로.
 *  종이보다 훨씬 어두운 곳(책상·키보드)은 흰색으로 지우고, 옅은 뒷면 비침도 지운다. */
export function enhance(g: Gray): Gray {
  const { w, h, data } = g;
  const size = Math.max(8, Math.round(Math.max(w, h) / 92));
  const bw = Math.ceil(w / size), bh = Math.ceil(h / size);
  const paper = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const vals: number[] = [];
      for (let y = by * size; y < Math.min(h, (by + 1) * size); y += 2)
        for (let x = bx * size; x < Math.min(w, (bx + 1) * size); x += 2) vals.push(data[y * w + x]!);
      vals.sort((a, b) => a - b);
      paper[by * bw + bx] = vals[Math.floor(vals.length * 0.85)]!; // 글자보다 밝은 쪽 = 종이
    }
  }
  const pageLight = [...paper].sort((a, b) => a - b)[Math.floor(paper.length * 0.75)]!;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = clamp(y / size - 0.5, 0, bh - 1), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = clamp(x / size - 0.5, 0, bw - 1), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), ax = fx - x0;
      const light = (paper[y0 * bw + x0]! * (1 - ax) + paper[y0 * bw + x1]! * ax) * (1 - ay)
        + (paper[y1 * bw + x0]! * (1 - ax) + paper[y1 * bw + x1]! * ax) * ay;
      out[y * w + x] = light <= pageLight * 0.5 ? 255 : clamp(((data[y * w + x]! / light - 0.4) / 0.48) * 255, 0, 255);
    }
  }
  eraseBlobs({ w, h, data: out });
  return { w, h, data: out };
}

/** 글자보다 훨씬 큰 검은 덩어리(책상 경계, 키보드, 상자 테두리, 긴 선)를 지운다 */
function eraseBlobs(g: Gray): void {
  const { w, h, data } = g;
  const limit = Math.max(w, h) * 0.05;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let start = 0; start < data.length; start++) {
    if (seen[start] || data[start]! >= 150) continue;
    const part: number[] = [];
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w;
      part.push(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const j = ny * w + nx;
          if (!seen[j] && data[j]! < 150) { seen[j] = 1; stack.push(j); }
        }
    }
    if (Math.max(x1 - x0, y1 - y0) < limit) continue;
    for (const i of part) { // 번진 가장자리까지 2픽셀 넓게
      const x = i % w, y = (i - x) / w;
      for (let ny = Math.max(0, y - 2); ny <= Math.min(h - 1, y + 2); ny++)
        for (let nx = Math.max(0, x - 2); nx <= Math.min(w - 1, x + 2); nx++) data[ny * w + nx] = 255;
    }
  }
}

/** 90도씩 시계 방향으로 돌리기 */
export function quarterTurn(g: Gray, turns: number): Gray {
  const t = ((turns % 4) + 4) % 4;
  if (t === 0) return g;
  const [w, h] = t === 2 ? [g.w, g.h] : [g.h, g.w];
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = t === 1 ? [y, g.h - 1 - x] : t === 2 ? [g.w - 1 - x, g.h - 1 - y] : [g.w - 1 - y, x];
      data[y * w + x] = g.data[sy * g.w + sx]!;
    }
  return { w, h, data };
}

/** 작게 줄이기 (칸 평균). 기울기·방향 계산용 */
export function shrink(g: Gray, maxSide: number): Gray {
  const f = Math.ceil(Math.max(g.w, g.h) / maxSide);
  if (f <= 1) return g;
  const w = Math.floor(g.w / f), h = Math.floor(g.h / f), data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) sum += g.data[(y * f + j) * g.w + x * f + i]!;
      data[y * w + x] = sum / (f * f);
    }
  return { w, h, data };
}

const MAX_SLOPE = 0.36;
const STEP = 0.02;

/** 한 구역의 글줄 기울기. 기울기를 바꿔 가며 가로로 잉크를 더했을 때 줄무늬가 가장 또렷한 값 */
function tileSlope(g: Gray, x0: number, y0: number, tw: number, th: number): { slope: number; weight: number } {
  const pad = Math.ceil((tw / 2) * MAX_SLOPE) + 3;
  const xc = x0 + tw / 2;
  const scores: number[] = [];
  const n = Math.round(MAX_SLOPE / STEP);
  for (let k = -n; k <= n; k++) {
    const rows = new Float64Array(th + pad * 2 + 2);
    for (let y = y0; y < y0 + th; y++)
      for (let x = x0; x < x0 + tw; x++) {
        const ink = 255 - g.data[y * g.w + x]!;
        if (ink <= 40) continue;
        // 소수 위치는 두 줄에 나눠 더한다. 반올림하면 기울기 0이 늘 가장 또렷해 보여 답이 0으로 쏠린다
        const pos = y - y0 - k * STEP * (x - xc) + pad, r = Math.floor(pos);
        rows[r]! += ink * (r + 1 - pos);
        rows[r + 1]! += ink * (pos - r);
      }
    let s = 0;
    for (let i = 4; i < rows.length; i++) s += (rows[i]! + 2 * rows[i - 1]! - 2 * rows[i - 3]! - rows[i - 4]!) ** 2;
    scores.push(s);
  }
  const best = scores.indexOf(Math.max(...scores));
  const mid = [...scores].sort((a, b) => a - b)[Math.floor(scores.length / 2)]!;
  if (mid === 0) return { slope: 0, weight: 0 };
  let k = best;
  if (best > 0 && best < scores.length - 1) { // 이웃 값으로 봉우리 위치를 더 정확히
    const a = scores[best - 1]!, b = scores[best]!, c = scores[best + 1]!;
    if (a - 2 * b + c < 0) k += (a - c) / (2 * (a - 2 * b + c));
  }
  return { slope: (k - n) * STEP, weight: clamp(scores[best]! / mid - 1.3, 0, 4) };
}

/** 글줄이 옆으로 누워 있나 (사진이 90도 돌아갔나) */
export function linesAreVertical(g: Gray): boolean {
  const strength = (s: Gray) => slopes(s).reduce((sum, t) => sum + t.weight, 0);
  const small = shrink(g, 1000);
  return strength(quarterTurn(small, 1)) > strength(small) * 1.3;
}

function slopes(s: Gray) {
  const out: { x: number; y: number; slope: number; weight: number }[] = [];
  const tw = Math.floor(s.w / 7), th = Math.floor(s.h / 7);
  if (tw < 8 || th < 8) return out;
  for (let y = 0; y + th <= s.h; y += Math.floor(th / 2))
    for (let x = 0; x + tw <= s.w; x += Math.floor(tw / 2)) {
      const t = tileSlope(s, x, y, tw, th);
      if (t.weight > 0) out.push({ x: ((x + tw / 2) / s.w) * 2 - 1, y: ((y + th / 2) / s.h) * 2 - 1, ...t });
    }
  return out;
}

/** 펼친 책(가로 사진)이면 가운데 접힌 곳을 찾아 왼쪽·오른쪽 쪽으로 나눈다. 아니면 그대로 한 장 */
export function splitSpread(g: Gray): Gray[] {
  if (g.w < g.h * 1.1) return [g];
  const s = shrink(g, 1000);
  const lo = Math.floor(s.w * 0.35), hi = Math.ceil(s.w * 0.65), band = Math.max(3, Math.round(s.w * 0.008));
  let total = 0;
  for (const v of s.data) if (v < 170) total++;
  let best = { ink: Infinity, x: 0, tilt: 0 };
  for (let tilt = -0.2; tilt <= 0.201; tilt += 0.01) { // 접힌 곳은 조금 기울어 있을 수 있다
    const cols = new Float64Array(s.w);
    for (let y = 0; y < s.h; y++)
      for (let x = lo - 100; x < hi + 100; x++) {
        if (x < 0 || x >= s.w || s.data[y * s.w + x]! >= 170) continue;
        const c = Math.round(x - tilt * (y - s.h / 2));
        if (c >= 0 && c < s.w) cols[c]!++;
      }
    for (let x = lo; x < hi; x++) {
      let ink = 0;
      for (let i = -band; i <= band; i++) ink += cols[x + i] ?? 0;
      // 잉크가 같으면 가운데에 가까운 쪽
      ink += Math.abs(x - s.w / 2) * 0.01 + Math.abs(tilt) * 5;
      if (ink < best.ink) best = { ink, x, tilt };
    }
  }
  if (best.ink > ((total * (band * 2 + 1)) / s.w) * 0.35) return [g]; // 가운데에도 글자가 있다 = 한 쪽
  const f = g.w / s.w;
  const cut = (y: number) => Math.round((best.x + best.tilt * (y / f - s.h / 2)) * f);
  const edge = [cut(0), cut(g.h - 1)];
  const leftW = clamp(Math.max(...edge), 1, g.w), rightX = clamp(Math.min(...edge), 0, g.w - 1);
  const left = new Uint8Array(leftW * g.h).fill(255), right = new Uint8Array((g.w - rightX) * g.h).fill(255);
  for (let y = 0; y < g.h; y++) {
    const c = clamp(cut(y), rightX, leftW), row = y * g.w;
    left.set(g.data.subarray(row, row + c), y * leftW);
    right.set(g.data.subarray(row + c, row + g.w), y * (g.w - rightX) + c - rightX);
  }
  return [{ w: leftW, h: g.h, data: left }, { w: g.w - rightX, h: g.h, data: right }];
}

/** 기울기 지도: 구역별 기울기를 매끈한 곡면 하나로 맞춘다 (튀는 값은 빼고 다시) */
function slopeField(g: Gray): (x: number, y: number) => number {
  const basis = (x: number, y: number) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y];
  let tiles = slopes(shrink(g, 1000));
  if (tiles.length < 12) return () => 0;
  let coef = fit(tiles, basis);
  const at = (x: number, y: number) => basis(x, y).reduce((s, b, i) => s + b * coef[i]!, 0);
  for (let i = 0; i < 4; i++) {
    const errs = tiles.map((t) => Math.abs(t.slope - at(t.x, t.y)));
    const cutoff = Math.max(0.02, 2.5 * [...errs].sort((a, b) => a - b)[Math.floor(errs.length / 2)]!);
    const kept = tiles.filter((_, k) => errs[k]! <= cutoff);
    if (kept.length < 12) break;
    tiles = kept;
    coef = fit(tiles, basis);
  }
  // 곡면이 못 따라간 부분은 가까운 구역의 차이로 더 맞춘다
  const near = (x: number, y: number) => {
    let sum = 0, total = 0.5;
    for (const t of tiles) {
      const w = t.weight * Math.exp(-((t.x - x) ** 2 + (t.y - y) ** 2) / 0.06);
      sum += w * (t.slope - at(t.x, t.y));
      total += w;
    }
    return sum / total;
  };
  const limit = Math.max(...tiles.map((t) => Math.abs(t.slope))); // 글자 없는 모서리에서 곡면이 튀지 않게
  // 자주 불리므로 격자에 미리 계산해 둔다
  const N = 40;
  const grid = Array.from({ length: (N + 1) ** 2 }, (_, i) => {
    const x = ((i % (N + 1)) / N) * 2 - 1, y = (Math.floor(i / (N + 1)) / N) * 2 - 1;
    return clamp(at(x, y) + near(x, y), -limit, limit);
  });
  return (x, y) => grid[Math.round(((y + 1) / 2) * N) * (N + 1) + Math.round(((x + 1) / 2) * N)]!;
}

/** 가중 최소제곱 (작은 연립방정식) */
function fit(pts: { x: number; y: number; slope: number; weight: number }[], basis: (x: number, y: number) => number[]): number[] {
  const n = basis(0, 0).length;
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? (i ? 0.3 : 1e-6) : 0)));
  for (const p of pts) {
    const b = basis(p.x, p.y);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) m[i]![j]! += p.weight * b[i]! * b[j]!;
      m[i]![n]! += p.weight * b[i]! * p.slope;
    }
  }
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r]![i]!) > Math.abs(m[pivot]![i]!)) pivot = r;
    [m[i], m[pivot]] = [m[pivot]!, m[i]!];
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const k = m[r]![i]! / m[i]![i]!;
      for (let c = i; c <= n; c++) m[r]![c]! -= k * m[i]![c]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

function sample(g: Gray, x: number, y: number): number {
  if (x < 0 || y < 0 || x > g.w - 1 || y > g.h - 1) return 255;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(g.w - 1, x0 + 1), y1 = Math.min(g.h - 1, y0 + 1);
  const ax = x - x0, ay = y - y0, d = g.data, w = g.w;
  return (d[y0 * w + x0]! * (1 - ax) + d[y0 * w + x1]! * ax) * (1 - ay) + (d[y1 * w + x0]! * (1 - ax) + d[y1 * w + x1]! * ax) * ay;
}

/** 전체 기울기를 돌려 바로잡고, 남은 휘어짐은 글줄을 따라 펴면서 긴 변을 longSide로 맞춘다 */
export function straighten(g: Gray, longSide: number): Gray {
  const f1 = slopeField(g);
  // 가운데 부분의 평균 기울기 = 돌릴 각도
  let sum = 0, n = 0;
  for (let y = -0.6; y <= 0.61; y += 0.2) for (let x = -0.6; x <= 0.61; x += 0.2) { sum += f1(x, y); n++; }
  const angle = Math.atan(sum / n);
  const scale = longSide / Math.max(g.w, g.h);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const w = Math.round((g.w * cos + g.h * Math.abs(sin)) * scale), h = Math.round((g.h * cos + g.w * Math.abs(sin)) * scale);
  const turned = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / scale, dy = (y - h / 2) / scale;
      turned[y * w + x] = sample(g, g.w / 2 + dx * cos - dy * sin, g.h / 2 + dx * sin + dy * cos);
    }
  return flatten({ w, h, data: turned });
}

/** 휘어진 글줄 펴기: 가운데에서 양옆으로 기울기를 따라가며 원래 높이를 찾는다 */
function flatten(t: Gray): Gray {
  const { w, h } = t;
  const f2 = slopeField(t);
  const cell = 16, cw = Math.ceil(w / cell) + 1, ch = Math.ceil(h / cell) + 1, mid = Math.floor(cw / 2);
  const srcY = new Float32Array(cw * ch);
  for (let r = 0; r < ch; r++) {
    srcY[r * cw + mid] = r * cell;
    for (const dir of [1, -1]) {
      let y = r * cell;
      for (let c = mid + dir; c >= 0 && c < cw; c += dir) {
        y += dir * cell * f2(clamp((((c - dir / 2) * cell) / w) * 2 - 1, -1, 1), clamp((y / h) * 2 - 1, -1, 1));
        srcY[r * cw + c] = y;
      }
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const r = Math.floor(y / cell), ay = y / cell - r;
    for (let x = 0; x < w; x++) {
      const c = Math.floor(x / cell), ax = x / cell - c, i = r * cw + c;
      const sy = (srcY[i]! * (1 - ax) + srcY[i + 1]! * ax) * (1 - ay) + (srcY[i + cw]! * (1 - ax) + srcY[i + cw + 1]! * ax) * ay;
      out[y * w + x] = sample(t, x, sy);
    }
  }
  return { w, h, data: out };
}
