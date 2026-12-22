// 2026-12-23에 잠깐 쓴 방식(최대 8색 + 선)으로 저장된 표지를 보여 준다. 새 표지는 art.ts가 만든다.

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
const mix = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): RGB => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * k) as RGB;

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

export function unpackPrint(p: Print): PrintPixels {
  const s = atob(p.data), tone = new Uint8Array(N), line = new Uint8Array(N);
  for (let i = 0; i < s.length; i++) {
    const v = s.charCodeAt(i);
    tone[i * 2] = v & 7; line[i * 2] = (v >> 3) & 1; tone[i * 2 + 1] = (v >> 4) & 7; line[i * 2 + 1] = v >> 7;
  }
  return { tone, line };
}
