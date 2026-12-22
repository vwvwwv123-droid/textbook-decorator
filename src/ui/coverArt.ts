// 표지 한 장을 캔버스에 그린다. 색면 그림(사진이나 제목에서 만든 것)을 배치하거나, 그림 없이 제목과 색만으로
import { ART, contrast, coverColors, titleLines, wordLines, type Motif, type PhotoStyle, type PlainStyle, type ShapeStyle } from '../domain/cover';
import { paperAndInk, PRINT_H, PRINT_W, tint, type PrintPixels } from '../domain/print';
import { h } from './dom';

const FONT = '"Black Han Sans", "Malgun Gothic", sans-serif';
type Color = { bg: string; pop: string };
interface ShapeDrawing extends Color { style: ShapeStyle; map: Uint8Array; title: string }
interface PlainDrawing extends Color { style: PlainStyle; title: string }
interface PhotoDrawing extends Color {
  style: PhotoStyle;
  title: string;
  print: PrintPixels & { colors: string[] };
  /** 사진에서 뽑은 색. 고른 색과 같으면 원본 색 그대로 그린다 */
  photo: Color;
}
export type CoverDrawing = ShapeDrawing | PlainDrawing | PhotoDrawing;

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
  if ('print' in d) drawPhoto(g, d); else if ('map' in d) drawShape(g, d); else drawPlain(g, d);
  g.fillStyle = '#0002'; // 책등 그늘
  g.fillRect(0, 0, 22, 700);
}

/** 그림 없는 표지: 제목이 주인공 */
function drawPlain(g: CanvasRenderingContext2D, d: PlainDrawing): void {
  const [bg, mid, ink, pop] = coverColors(d), lines = titleLines(d.title), second = contrast(bg, pop) > 1.25 ? pop : mid;
  const fill = (color: string, x: number, y: number, w: number, height: number) => { g.fillStyle = color; g.fillRect(x, y, w, height); };
  fill(bg, 0, 0, 500, 700);
  if (d.style === 'half') {
    fill(second, 0, 430, 500, 270);
    write(g, lines, { x: 46, y: 50, w: 420, h: 340, max: 96 }, ink);
  } else if (d.style === 'rule') {
    fill(ink, 46, 56, 420, 5);
    const y = 92 + write(g, lines, { x: 46, y: 88, w: 420, h: 420, max: 88 }, ink) + 26;
    fill(ink, 46, y, 420, 5);
    fill(second, 46, 600, 44, 44);
  } else if (d.style === 'belt') {
    const height = Math.min(380, lines.length * 84 + 80), y = 350 - height / 2;
    fill(second, 0, y, 500, height);
    write(g, lines, { x: 46, y: y + 40, w: 420, h: height - 80, max: 78 }, inkOn(second));
  } else if (d.style === 'corner') {
    g.fillStyle = second;
    g.beginPath(); g.moveTo(500, 330); g.lineTo(500, 700); g.lineTo(130, 700); g.fill();
    write(g, lines, { x: 46, y: 50, w: 420, h: 300, max: 92 }, ink);
  } else if (d.style === 'label') {
    fill(second, 0, 0, 500, 700);
    const height = Math.min(420, lines.length * 74 + 96);
    fill(bg, 62, 96, 380, height);
    g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(76, 110, 352, height - 28);
    write(g, lines, { x: 96, y: 144, w: 312, h: height - 96, max: 68 }, ink, true);
  } else {
    write(g, wordLines(d.title), { x: 40, y: 40, w: 430, h: 610, max: 190 }, ink);
    fill(second, 22, 672, 478, 28);
  }
}

function drawShape(g: CanvasRenderingContext2D, d: ShapeDrawing): void {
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
}

/** 칸마다 정한 색으로 PRINT_W×PRINT_H 그림을 만든다. null은 투명 */
function layer(color: (i: number) => readonly number[] | null): HTMLCanvasElement {
  const canvas = h('canvas', { width: String(PRINT_W), height: String(PRINT_H) });
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(PRINT_W, PRINT_H), px = img.data;
  for (let i = 0; i < PRINT_W * PRINT_H; i++) {
    const c = color(i);
    if (c) { px[i * 4] = c[0]!; px[i * 4 + 1] = c[1]!; px[i * 4 + 2] = c[2]!; px[i * 4 + 3] = 255; }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function drawPhoto(g: CanvasRenderingContext2D, d: PhotoDrawing): void {
  const { tone, line, colors } = d.print, lines = titleLines(d.title);
  const original = d.bg === d.photo.bg && d.pop === d.photo.pop;
  const fill = (color: string, x: number, y: number, w: number, height: number) => { g.fillStyle = color; g.fillRect(x, y, w, height); };
  const { paper, ink } = paperAndInk(d), spot = colors.indexOf(d.photo.pop); // 포인트색 칸
  const second = contrast(d.bg, d.pop) > 1.25 ? d.pop : inkOn(d.bg);

  if (d.style === 'line') {
    const dark = rgb(ink), pop = rgb(contrast(paper, d.pop) > 1.4 ? d.pop : d.bg);
    // 가장 어두운 색이 너무 넓으면 화면이 까매지므로 선만 그린다
    let deep = 0;
    for (const t of tone) if (t === 0) deep++;
    const solid = deep < tone.length * 0.4;
    fill(paper, 0, 0, 500, 700);
    g.drawImage(layer((i) => (tone[i] === spot ? pop : null)), 7, 6, 500, 700); // 색을 살짝 어긋나게 찍은 인쇄물처럼
    g.drawImage(layer((i) => (line[i] || (solid && tone[i] === 0) ? dark : null)), 0, 0, 500, 700);
    return;
  }
  if (d.style === 'print') {
    const dark = rgb(ink), pop = rgb(contrast(paper, d.pop) > 1.4 ? d.pop : d.bg);
    const y = colors.map((c) => { const [r, gg, b] = rgb(c); return 0.299 * r + 0.587 * gg + 0.114 * b; });
    const lo = Math.min(...y), hi = Math.max(...y, lo + 1), raw = y.map((v) => 1 - (v - lo) / (hi - lo));
    // 어두운 표지도 새까매지지 않게, 중간 밝기가 늘 비슷한 크기의 점이 되도록 맞춘다
    const count = colors.map(() => 0);
    for (const t of tone) count[t]!++;
    let seen = 0;
    const middle = raw[count.findIndex((n) => (seen += n) >= tone.length / 2)]!;
    const curve = Math.min(5, Math.max(0.8, Math.log(0.3) / Math.log(Math.min(0.95, Math.max(0.05, middle)))));
    const shade = raw.map((v, i) => (i === spot ? 0.35 : 1) * v ** curve); // 포인트색 자리는 점을 작게 해 색이 보이게
    fill(paper, 0, 0, 500, 700);
    g.drawImage(layer((i) => (tone[i] === spot ? pop : null)), 5, 4, 500, 700);
    // 45도로 기울인 점. 어두운 곳일수록 점이 크다
    const step = 4, k = 500 / PRINT_W;
    g.fillStyle = ink;
    g.beginPath();
    for (let row = 0; row * step < PRINT_H + step; row++)
      for (let x = row % 2 ? step : 0; x < PRINT_W + step; x += step * 2) {
        const cy = row * step;
        let s = 0, n = 0;
        for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) {
          const px = Math.round(x + u), py = Math.round(cy + v);
          if (px >= 0 && py >= 0 && px < PRINT_W && py < PRINT_H) { s += shade[tone[py * PRINT_W + px]!]!; n++; }
        }
        const r = n ? step * 1.12 * Math.sqrt(s / n) : 0;
        if (r > 0.7) { g.moveTo((x + r) * k, cy * k); g.arc(x * k, cy * k, r * k, 0, 7); }
      }
    g.fill();
    g.drawImage(layer((i) => (line[i] ? dark : null)), 0, 0, 500, 700);
    return;
  }

  const painted = (original ? colors : tint(colors, d)).map(rgb);
  // 선은 그 자리 색을 어둡게 한 것으로: 작은 글씨와 윤곽이 또렷해진다. 다른 색 번호를 쓰면 엉뚱한 색 점이 튄다
  const edge = painted.map((c) => c.map((v, i) => v * 0.35 + painted[0]![i]! * 0.65));
  const picture = layer((i) => (line[i] ? edge : painted)[tone[i]!]!);
  if (d.style === 'poster' || d.style === 'band') {
    g.drawImage(picture, 0, 0, 500, 700);
    if (d.style === 'band') {
      const height = Math.min(230, lines.length * 62 + 52), y = 650 - height;
      fill(second, 0, y - 7, 500, height + 14);
      fill(d.bg, 0, y, 500, height);
      write(g, lines, { x: 46, y: y + 26, w: 420, h: height - 52, max: 60 }, inkOn(d.bg));
    }
  } else if (d.style === 'frame') {
    fill(d.bg, 0, 0, 500, 700);
    write(g, lines, { x: 46, y: 32, w: 420, h: 140, max: 70 }, inkOn(d.bg));
    fill(second, 82, 190, 346, 480);
    g.drawImage(picture, 90, 198, 330, 462 + 2);
  } else {
    const y = Math.min(430, 34 + write(g, wordLines(d.title), { x: 40, y: 34, w: 430, h: 360, max: 130 }, '#0000') + 34);
    fill(d.bg, 0, 0, 500, y);
    write(g, wordLines(d.title), { x: 40, y: 34, w: 430, h: 360, max: 130 }, inkOn(d.bg));
    // 폭을 꽉 채우고 가운데보다 조금 아래를 보여 주되, 글씨나 얼굴이 잘리지 않게 한산한 줄에서 자른다
    const part = ((700 - y) / 700) * PRINT_H, room = PRINT_H - part;
    const busy = (row: number) => { let n = 0; for (let v = row; v < row + 6; v++) for (let x = 1; x < PRINT_W; x++) if (tone[v * PRINT_W + x] !== tone[v * PRINT_W + x - 1]) n++; return n + Math.abs(row - room * 0.6) * 0.25; };
    let from = Math.round(room * 0.6);
    for (let row = Math.round(room * 0.25); row <= room * 0.95; row += 3) if (busy(row) < busy(from)) from = row;
    g.drawImage(picture, 0, from, PRINT_W, part, 0, y, 500, 700 - y);
    fill(second, 0, y, 500, 8);
  }
}

/** 표지 그림. 제목 글꼴은 쓰는 글자만 나중에 받으므로, 다 받으면 다시 그린다 */
export function coverCanvas(d: CoverDrawing, width: number): HTMLCanvasElement {
  const canvas = h('canvas', { width: String(width), height: String(Math.round(width * 1.4)), 'aria-hidden': 'true' });
  draw(canvas, d);
  const font = '40px "Black Han Sans"';
  if (d.title.trim() && !document.fonts.check(font, d.title)) document.fonts.load(font, d.title).then(() => draw(canvas, d), () => {});
  return canvas;
}

// ---- 표지 사진이 없는 책의 그림: [번호(색면 지도와 같음), 길, 선 굵기]. 120×90 칸 ----
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const oval = (x: number, y: number, a: number, b: number) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0z`;
const SHAPES: [number, string, number?][][] = [
  [[2, 'M4 72h19v16H4zM27 58h19v30H27zM50 42h19v46H50zM73 26h19v62H73z'], [3, 'M96 8h19v80H96z']],
  [[2, dot(60, 46, 42)], [3, 'M60 46V4a42 42 0 0 1 36 63z'], [0, dot(60, 46, 14)]],
  [[2, 'M18 20L60 46 102 16M60 46L28 76M60 46l38 28', 5], [3, dot(60, 46, 15)], [2, dot(18, 20, 10) + dot(102, 16, 10) + dot(28, 76, 10) + dot(98, 74, 10)]],
  [[2, 'M0 50q15-44 30 0t30 0 30 0 30 0v40H0z'], [3, dot(92, 18, 13)]],
];
const made = new Map<number | Motif, Uint8Array>();

/** 제목에 맞춘 그림 (domain/cover.ts의 MOTIFS) */
const MOTIF_SHAPES: Record<Motif, [number, string, number?][]> = {
  chart: SHAPES[0]!,
  network: SHAPES[2]!,
  database: [[2, 'M22 14h76v66H22z' + oval(60, 80, 38, 10)], [0, 'M22 34h76v5H22zM22 56h76v5H22z'], [3, oval(60, 14, 38, 10)]],
  code: [[2, 'M8 6h104v80H8z'], [3, 'M8 6h104v16H8z'], [0, 'M42 36L26 53 42 70M78 36L94 53 78 70M66 34L54 72', 6]],
  speech: [[2, 'M6 6h72v46H34L20 66V52H6z'], [3, 'M46 34h68v40h-12v14L88 74H46z'], [0, 'M20 20h44v5H20z' + dot(64, 54, 4) + dot(80, 54, 4) + dot(96, 54, 4)]],
  math: [[2, 'M6 86L56 6v80z'], [3, dot(86, 58, 28)], [0, 'M44 74h12v12H44z'], [1, 'M56 6h8v80h-8z']],
  flask: [[2, 'M48 4h24v30l30 46q4 8-6 8H24q-10 0-6-8l30-46z'], [3, 'M34 60h52l14 22q2 4-4 4H24q-6 0-4-4z'], [0, dot(52, 72, 5) + dot(70, 68, 4)], [1, 'M42 2h36v7H42z']],
  atom: [[2, oval(60, 46, 54, 19), 5], [2, 'M44 -1C60 8 88 50 76 90C60 84 32 42 44 -1z', 5], [2, 'M76 -1C60 8 32 50 44 90C60 84 88 42 76 -1z', 5], [3, dot(60, 45, 13)]],
  leaf: [[2, 'M14 82C4 30 44 4 110 6C112 60 72 92 14 82z'], [3, dot(98, 76, 11)], [0, 'M10 88Q44 50 88 24M42 57L42 32M60 42L88 48', 5]],
  heart: [[3, 'M60 88C10 54 4 32 18 14C32 -2 52 6 60 22C68 6 88 -2 102 14C116 32 110 54 60 88z'], [0, 'M8 46h32l9-18 14 34 9-16h40', 5]],
  temple: [[3, 'M60 2L112 28H8z'], [2, 'M18 34h14v40H18zM42 34h14v40H42zM64 34h14v40H64zM88 34h14v40H88zM8 78h104v10H8z']],
  globe: [[2, dot(60, 46, 42)], [0, oval(60, 46, 18, 42) + 'M18 46h84', 4], [3, dot(98, 14, 12)]],
  music: [[2, 'M42 10L98 2v14L42 24z' + 'M38 10h7v62h-7zM92 2h7v62h-7z'], [3, oval(30, 74, 16, 12) + oval(84, 66, 16, 12)]],
  design: [[2, 'M4 30h52v58H4z'], [3, dot(78, 32, 30)], [1, 'M88 44L116 88H60z']],
  pot: [[2, 'M18 38h84v36q0 14-14 14H32q-14 0-14-14z'], [3, 'M12 26h96v9H12z' + dot(60, 19, 7)], [2, 'M4 46h12v9H4zM104 46h12v9h-12z']],
  gear: [[2, dot(60, 46, 30)], [2, 'M60 2v88M16 46h88M29 15l62 62M91 15L29 77', 15], [3, dot(60, 46, 15)]],
  book: [[2, 'M4 14Q34 4 57 18V86Q34 72 4 82zM116 14Q86 4 63 18V86Q86 72 116 82z'], [3, 'M84 4h16v44l-8-8-8 8z']],
};

/** motif가 있으면 제목에 맞춘 그림, 없으면 책마다 정해진 기본 무늬 */
export function shapeMap(shape: number | Motif): Uint8Array {
  const known = made.get(shape);
  if (known) return known;
  const map = new Uint8Array(ART * ART);
  for (const [role, path, line] of typeof shape === 'number' ? SHAPES[shape]! : MOTIF_SHAPES[shape]) {
    const g = h('canvas', { width: String(ART), height: String(ART) }).getContext('2d')!;
    g.setTransform(2.4, 0, 0, 2.4, 36, 74);
    if (line) { g.lineWidth = line; g.stroke(new Path2D(path)); } else g.fill(new Path2D(path));
    const px = g.getImageData(0, 0, ART, ART).data;
    for (let i = 0; i < map.length; i++) if (px[i * 4 + 3]! > 127) map[i] = role;
  }
  made.set(shape, map);
  return map;
}
