// 표지 한 장을 캔버스에 그린다. 색면 지도(그림) + 색 두 개 + 제목 → 디자인 여섯 가지
import { ART, contrast, coverColors, titleLines, wordLines, type CoverStyle } from '../domain/cover';
import { h } from './dom';

const FONT = '"Black Han Sans", "Malgun Gothic", sans-serif';
type Color = { bg: string; pop: string };
export interface CoverDrawing extends Color { style: CoverStyle; map: Uint8Array; title: string }

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const inkOn = (bg: string) => coverColors({ bg, pop: bg })[2];

/** 색면 지도에 색을 입힌다 */
function paint(map: Uint8Array, color: Color): HTMLCanvasElement {
  const canvas = h('canvas', { width: String(ART), height: String(ART) });
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(ART, ART), px = img.data;
  const colors = coverColors(color).map(rgb);
  for (let i = 0; i < map.length; i++) {
    const c = colors[map[i]!]!;
    px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** 칸 안에 들어가는 가장 큰 글씨로 제목을 쓰고, 차지한 높이를 돌려준다 */
function write(g: CanvasRenderingContext2D, lines: string[], box: { x: number; y: number; w: number; h: number; max: number }, color: string, center = false): number {
  g.font = `100px ${FONT}`;
  const widest = Math.max(1, ...lines.map((l) => g.measureText(l).width)) / 100;
  const size = Math.min(box.max, box.w / widest, box.h / (Math.max(1, lines.length) * 1.08));
  g.font = `${size}px ${FONT}`;
  g.fillStyle = color;
  g.textAlign = center ? 'center' : 'left';
  lines.forEach((l, i) => g.fillText(l, center ? box.x + box.w / 2 : box.x, box.y + size * 0.88 + i * size * 1.08));
  return lines.length * size * 1.08;
}

/** 모든 치수는 500×700 표지 기준 */
function draw(canvas: HTMLCanvasElement, d: CoverDrawing): void {
  const g = canvas.getContext('2d')!;
  g.setTransform(canvas.width / 500, 0, 0, canvas.width / 500, 0, 0);
  g.imageSmoothingQuality = 'high';
  const [bg, mid, ink, pop] = coverColors(d);
  const lines = titleLines(d.title);
  const fill = (color: string, x: number, y: number, w: number, height: number) => { g.fillStyle = color; g.fillRect(x, y, w, height); };
  const second = contrast(bg, pop) > 1.25 ? pop : mid; // 바탕과 포인트가 거의 같으면 중간색으로
  const top = { x: 46, y: 34, w: 420, h: 158, max: 78 };
  fill(bg, 0, 0, 500, 700);

  if (d.style === 'flat') {
    g.drawImage(paint(d.map, d), 0, 200, 500, 500);
    write(g, lines, top, ink);
  } else if (d.style === 'full') {
    g.drawImage(paint(d.map, d), -100, 0, 700, 700);
    const height = Math.min(260, lines.length * 70 + 44);
    fill(bg, 0, 642 - height, 500, 12);
    fill(ink, 0, 654 - height, 500, height);
    write(g, lines, { x: 46, y: 676 - height, w: 420, h: height - 44, max: 66 }, inkOn(ink));
  } else if (d.style === 'window') {
    fill(second, 0, 0, 500, 700);
    g.save();
    g.beginPath();
    g.arc(255, 452, 205, 0, 7);
    g.clip();
    g.drawImage(paint(d.map, d), 50, 247, 410, 410);
    g.restore();
    write(g, lines, { ...top, h: 180, max: 74 }, inkOn(second));
  } else if (d.style === 'pattern') {
    const a = paint(d.map, d), b = paint(d.map, second === pop ? { bg: pop, pop: bg } : { bg: mid, pop }), z = 500 / 3;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) g.drawImage((x + y) % 2 ? b : a, x * z, y * z - 30, z + 0.6, z + 0.6);
    const height = Math.min(360, lines.length * 62 + 56);
    fill(bg, 46, 338 - height / 2, 428, height + 24); // 그림과 글자 칸이 같은 색이어도 구분되게
    fill(ink, 58, 350 - height / 2, 404, height);
    write(g, lines, { x: 78, y: 378 - height / 2, w: 364, h: height - 56, max: 58 }, inkOn(ink), true);
  } else if (d.style === 'dots') {
    const n = 30, z = 500 / n, cell = ART / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const votes = [0, 0, 0, 0];
        for (let v = 1; v < cell; v += 3) for (let u = 1; u < cell; u += 3) votes[d.map[(y * cell + v) * ART + x * cell + u]!]!++;
        const role = votes.indexOf(Math.max(...votes));
        g.fillStyle = role === 3 ? pop : ink;
        g.beginPath();
        g.arc((x + 0.5) * z, 200 + (y + 0.5) * z, z * [0.09, 0.27, 0.47, 0.47][role]!, 0, 7);
        g.fill();
      }
    write(g, lines, top, ink);
  } else {
    const y = Math.max(write(g, wordLines(d.title), { x: 40, y: 34, w: 430, h: 390, max: 150 }, ink) + 60, 440), s = Math.min(230, 660 - y);
    fill(second, 0, y, 500, 700 - y);
    g.drawImage(paint(d.map, d), 464 - s, y + (700 - y - s) / 2, s, s);
  }
  fill('#0002', 0, 0, 22, 700); // 책등 그늘
}

/** 표지 그림. 제목 글꼴은 쓰는 글자만 나중에 받으므로, 다 받으면 다시 그린다 */
export function coverCanvas(d: CoverDrawing, width: number): HTMLCanvasElement {
  const canvas = h('canvas', { width: String(width), height: String(Math.round(width * 1.4)), 'aria-hidden': 'true' });
  draw(canvas, d);
  const font = '40px "Black Han Sans"';
  if (d.title.trim() && !document.fonts.check(font, d.title)) document.fonts.load(font, d.title).then(() => draw(canvas, d), () => {});
  return canvas;
}

// ---- 표지 사진이 없는 책의 기본 그림: [번호(색면 지도와 같음), 길, 선 굵기]. 120×90 칸 ----
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const SHAPES: [number, string, number?][][] = [
  [[2, 'M4 72h19v16H4zM27 58h19v30H27zM50 42h19v46H50zM73 26h19v62H73z'], [3, 'M96 8h19v80H96z']],
  [[2, dot(60, 46, 42)], [3, 'M60 46V4a42 42 0 0 1 36 63z'], [0, dot(60, 46, 14)]],
  [[2, 'M18 20L60 46 102 16M60 46L28 76M60 46l38 28', 5], [3, dot(60, 46, 15)], [2, dot(18, 20, 10) + dot(102, 16, 10) + dot(28, 76, 10) + dot(98, 74, 10)]],
  [[2, 'M0 50q15-44 30 0t30 0 30 0 30 0v40H0z'], [3, dot(92, 18, 13)]],
];
const made = new Map<number, Uint8Array>();

export function shapeMap(shape: number): Uint8Array {
  const known = made.get(shape);
  if (known) return known;
  const map = new Uint8Array(ART * ART);
  for (const [role, path, line] of SHAPES[shape]!) {
    const g = h('canvas', { width: String(ART), height: String(ART) }).getContext('2d')!;
    g.setTransform(2.4, 0, 0, 2.4, 36, 74);
    if (line) { g.lineWidth = line; g.stroke(new Path2D(path)); } else g.fill(new Path2D(path));
    const px = g.getImageData(0, 0, ART, ART).data;
    for (let i = 0; i < map.length; i++) if (px[i * 4 + 3]! > 127) map[i] = role;
  }
  made.set(shape, map);
  return map;
}
