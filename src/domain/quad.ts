// 사진에서 책의 네 변을 찾아 반듯하게 편다. 사용자가 맞춘 네모 근처에서만 찾는다.
export interface Point { x: number; y: number }
/** 왼쪽 위부터 시계 방향 */
export type Quad = [Point, Point, Point, Point];
export interface Pixels { data: ArrayLike<number>; width: number; height: number }

/**
 * 네모(box)의 각 변 근처에서 책과 바닥의 경계선을 찾는다. 뚜렷한 선이 없는 변은 네모를 그대로 쓴다.
 * reach: 얼마나 멀리까지 찾을지 (네모 크기에 대한 비율)
 */
export function findBook(img: Pixels, box: { x: number; y: number; w: number; h: number }, reach = 0.22): { quad: Quad; found: number } {
  const { data, width: W, height: H } = img;
  const color = (x: number, y: number, c: number) => data[(Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4 + c]!;
  type Line = { a: number; b: number; ok: boolean };
  /** 세로변이면 a·b는 위·아래 끝의 x, 가로변이면 왼쪽·오른쪽 끝의 y */
  const side = (vertical: boolean, at: number, from: number, to: number, outward: number): Line => {
    const size = vertical ? W : H, span = reach * (vertical ? box.w : box.h), count = 48;
    const lo = Math.max(3, Math.floor(at - span)), hi = Math.min(size - 4, Math.ceil(at + span));
    // 경계의 세기를 미리 재 둔다: [선 위의 자리][옆으로 옮긴 거리]
    const edge = Array.from({ length: count }, (_, i) => {
      const t = from + ((to - from) * (i + 0.5)) / count, row = new Float32Array(Math.max(0, hi - lo + 1));
      for (let p = lo; p <= hi; p++) {
        let d = 0;
        for (let c = 0; c < 3; c++) {
          const v = (o: number) => (vertical ? color(p + o, t, c) : color(t, p + o, c));
          // 양쪽 띠의 평균끼리 비교한다. 바로 옆 칸끼리 비교하면 책상 나뭇결도 테두리로 보인다
          let diff = 0;
          for (let o = 1; o <= 6; o++) diff += v(-o) - v(o);
          d += Math.abs(diff) / 6;
        }
        row[p - lo] = Math.min(90, d);
      }
      return row;
    });
    const all: { a: number; b: number; score: number }[] = [];
    const tilt = Math.min(hi - lo, Math.ceil(Math.abs(to - from) * 0.14));
    for (let a = lo; a <= hi; a++)
      for (let b = Math.max(lo, a - tilt); b <= Math.min(hi, a + tilt); b++) {
        let sum = 0, clear = 0;
        for (let i = 0; i < count; i++) {
          const e = edge[i]![Math.round(a + ((b - a) * (i + 0.5)) / count) - lo]!;
          sum += e;
          if (e > 18) clear++;
        }
        const part = clear / count, off = (a + b) / 2 - at;
        // 네모에서 멀수록 깎는다. 표지 안의 무늬보다 바깥 테두리를 조금 더 믿는다
        const score = (sum / count) * 1.22 + part * 40 - (Math.abs(off) / span) * 16 + (off * outward > 0 ? 5 : 0);
        if (part > 0.62) all.push({ a, b, score });
      }
    if (!all.length) return { a: at, b: at, ok: false };
    // 표지 안의 굵은 선이 테두리보다 뚜렷할 때가 있다. 비슷하게 뚜렷하면 가장 바깥 선을 고르고, 그 근처에서 제일 맞는 자리로
    const top = Math.max(...all.map((l) => l.score)), out = (l: { a: number; b: number }) => (l.a + l.b) * outward;
    const good = all.filter((l) => l.score > top * 0.86), outer = Math.max(...good.map(out));
    let best = good.find((l) => out(l) === outer)!;
    for (;;) { // 바깥에서부터 더 뚜렷한 자리로 조금씩 옮겨 간다
      const next = good.filter((l) => Math.abs(l.a - best.a) + Math.abs(l.b - best.b) <= 4).reduce((m, l) => (l.score > m.score ? l : m), best);
      if (next === best) break;
      best = next;
    }
    return { a: best.a, b: best.b, ok: true };
  };
  const x0 = box.x, x1 = box.x + box.w, y0 = box.y, y1 = box.y + box.h;
  const left = side(true, x0, y0, y1, -1), right = side(true, x1, y0, y1, 1), up = side(false, y0, x0, x1, -1), down = side(false, y1, x0, x1, 1);
  const meet = (v: Line, u: Line): Point => {
    // x = v.a + (y - y0)·kv, y = u.a + (x - x0)·ku
    const kv = (v.b - v.a) / (y1 - y0), ku = (u.b - u.a) / (x1 - x0);
    const x = (v.a + kv * (u.a - y0 - ku * x0)) / (1 - kv * ku);
    return { x, y: u.a + ku * (x - x0) };
  };
  const quad: Quad = [meet(left, up), meet(right, up), meet(right, down), meet(left, down)];
  return { quad, found: [left, right, up, down].filter((l) => l.ok).length };
}

/** 사각형 안을 w×h로 반듯하게 편다. inset만큼 안쪽을 잘라 테두리에 남은 바닥을 없앤다 */
export function flattenQuad(img: Pixels, quad: Quad, w: number, h: number, inset = 0.02): Uint8ClampedArray {
  const [p0, p1, p2, p3] = quad;
  // 단위 정사각형 → 사각형 원근 변환
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x, d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y;
  const out = new Uint8ClampedArray(w * h * 4), n = 3; // 한 칸을 3×3으로 나눠 평균
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, gg = 0, bb = 0;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const u = inset + (1 - 2 * inset) * ((x + (i + 0.5) / n) / w), v = inset + (1 - 2 * inset) * ((y + (j + 0.5) / n) / h), z = g * u + k * v + 1;
          const sx = Math.min(img.width - 1, Math.max(0, Math.round((a * u + b * v + p0.x) / z))), sy = Math.min(img.height - 1, Math.max(0, Math.round((d * u + e * v + p0.y) / z)));
          const q = (sy * img.width + sx) * 4;
          r += img.data[q]!; gg += img.data[q + 1]!; bb += img.data[q + 2]!;
        }
      const o = (y * w + x) * 4;
      out[o] = r / (n * n); out[o + 1] = gg / (n * n); out[o + 2] = bb / (n * n); out[o + 3] = 255;
    }
  return out;
}
