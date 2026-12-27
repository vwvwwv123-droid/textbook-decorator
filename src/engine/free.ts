// 무료 엔진: Tesseract.js (기기 안 OCR). 해설 없음. 개발용 (설계 D2)
// 사진 고치기(pageImage) → 두 모델로 읽기 → 낱말마다 고르기(ocrMerge) → 줄 정리(ocrLines) → 칸 나누기
// 한국어·영어 글자 데이터는 처음 한 번 인터넷에서 받는다.
import { createWorker, PSM, type Line, type Worker } from 'tesseract.js';
import { arrangeLines, missedLines, ocrParagraphs, type OcrLine } from '../domain/ocrLines';
import { mergeLine, type OcrWord } from '../domain/ocrMerge';
import { enhance, linesAreVertical, quarterTurn, shrink, splitSpread, straighten, toGray, type Gray } from '../domain/pageImage';
import { toBlocks } from '../domain/structure';
import { EngineError, type Engine, type PageImage, type Progress } from './types';

/** 읽을 때 한 쪽의 긴 변 크기. 실제 교재 사진 3장으로 비교해 고른 값 */
const PAGE_LONG_SIDE = 3300;
/** 이보다 큰 폰 사진은 먼저 줄인다 (메모리 아끼기) */
const PHOTO_LONG_SIDE = 3200;

type Workers = { mixed: Worker; korean: Worker };
let workers: Promise<Workers> | null = null;
let report: Progress | undefined;

function getWorkers(): Promise<Workers> {
  workers ??= (async () => {
    const make = async (langs: string[], main: boolean, mode: PSM) => {
      const w = await createWorker(langs, 1, {
        logger: (m) => { if (main) report?.(m.progress, m.status === 'recognizing text' ? '글자 읽는 중' : '준비 중'); },
      });
      await w.setParameters({ tessedit_pageseg_mode: mode });
      return w;
    };
    // 한국어 데이터를 두 번 받지 않게 차례로 만든다.
    // AUTO는 글·그림을 잘 가르지만 큰 제목을 그림으로 보고 건너뛸 때가 있어, 한국어 쪽은 다른 방식으로 읽어 빠진 줄을 채운다
    const mixed = await make(['kor', 'eng'], true, PSM.AUTO);
    const korean = await make(['kor'], false, PSM.SPARSE_TEXT);
    return { mixed, korean };
  })();
  workers.catch(() => { workers = null; }); // 인터넷이 끊겨 실패했으면 다음에 다시 시도
  return workers;
}

export const freeEngine: Engine = {
  name: 'free',
  label: '무료 엔진 (Tesseract)',
  canExplain: false,
  async read(page: PageImage, onProgress?: Progress) {
    report = undefined;
    onProgress?.(0, '사진 고치는 중');
    await new Promise((r) => setTimeout(r, 30)); // 안내 글자가 화면에 먼저 보이게
    let gray = enhance(await grayOf(page));
    const vertical = linesAreVertical(gray);
    report = (p) => onProgress?.(p * 0.05, '준비 중');
    const w = await getWorkers().catch(() => { throw new EngineError('글자 읽기 데이터를 받지 못했어요. 인터넷 연결을 확인해 주세요.', { stop: true }); });
    const turned = vertical ? await uprightTurn(gray, w.korean) : 0;
    if (turned) gray = quarterTurn(gray, turned);

    const pages = splitSpread(gray);
    const paragraphs: string[] = [];
    for (let i = 0; i < pages.length; i++) {
      const canvas = toCanvas(straighten(pages[i]!, PAGE_LONG_SIDE));
      report = (p) => onProgress?.((i + p) / pages.length, pages.length > 1 ? `글자 읽는 중 (${i === 0 ? '왼쪽' : '오른쪽'})` : '글자 읽는 중');
      const [mixed, korean] = await Promise.all([readLines(w.mixed, canvas), readLines(w.korean, canvas)]);
      paragraphs.push(...ocrParagraphs(arrangeLines(mergeLines(mixed, korean)))); // 잡음 줄을 뺀 뒤의 글이 원문
    }
    report = undefined;
    return { blocks: toBlocks(paragraphs), original: paragraphs.join('\n'), turned };
  },
};

async function readLines(w: Worker, canvas: HTMLCanvasElement): Promise<Line[]> {
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
}

function mergeLines(mixed: Line[], korean: Line[]): OcrLine[] {
  const words = (l: Line): OcrWord[] => l.words.map((w) => ({ text: w.text, confidence: w.confidence, ...w.bbox }));
  const koreanWords = korean.flatMap(words);
  const place = (l: Line) => ({ top: l.bbox.y0, bottom: l.bbox.y1, left: l.bbox.x0, right: l.bbox.x1 });
  const lines = mixed.map((l) => {
    const m = mergeLine(l.text.trim(), words(l), koreanWords);
    return { text: cleanOcr(m.text), confidence: Math.max(l.confidence, m.confidence), ...place(l) };
  });
  return [...lines, ...missedLines(lines, korean.map((l) => ({ text: cleanOcr(l.text.trim()), confidence: l.confidence, ...place(l) })))];
}

/** 옆으로 누운 사진: 시계 방향 1번·3번 돌린 것을 작게 읽어 보고 더 잘 읽히는 쪽 */
async function uprightTurn(g: Gray, w: Worker): Promise<1 | 3> {
  const small = shrink(g, 2300);
  const score = async (turns: number) => (await w.recognize(toCanvas(quarterTurn(small, turns)))).data.confidence;
  const one = await score(1), three = await score(3);
  return one > three ? 1 : 3;
}

/** 책 표지 사진에서 제목 읽기: 가장 큰 글씨 줄들. 못 읽으면 빈 글자.
 *  본문용 보정(enhance)은 큰 덩어리를 지워 표지의 큰 제목까지 없애므로 쓰지 않는다 */
export async function readCoverTitle(photo: HTMLCanvasElement): Promise<string> {
  const { korean } = await getWorkers();
  const lines = (await readLines(korean, toCanvas(await grayOf(photo))))
    .map((l) => ({ text: cleanOcr(l.text.trim()), height: l.bbox.y1 - l.bbox.y0, top: l.bbox.y0, confidence: l.confidence }))
    .filter((l) => l.confidence >= 60 && (l.text.match(/[가-힣]/g) ?? []).length >= 2);
  const biggest = Math.max(0, ...lines.map((l) => l.height));
  return lines.filter((l) => l.height >= biggest * 0.7).sort((a, b) => a.top - b.top).slice(0, 3).map((l) => l.text).join(' ');
}

async function grayOf(page: PageImage): Promise<Gray> {
  const src = page instanceof Blob ? await createImageBitmap(page) : page;
  const scale = Math.min(1, PHOTO_LONG_SIDE / Math.max(src.width, src.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(src.width * scale);
  canvas.height = Math.round(src.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return toGray(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

function toCanvas(g: Gray): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(g.w, g.h);
  for (let i = 0, k = 0; i < g.data.length; i++, k += 4) {
    img.data[k] = img.data[k + 1] = img.data[k + 2] = g.data[i]!;
    img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Tesseract는 한글 글자마다 빈칸을 넣는 경우가 있다: "일 관 된" → "일관된"
 *  한 글자 낱말이 3개 이상 이어질 때만 붙인다 ("할 수 없다"의 "수"는 그대로) */
export function cleanOcr(s: string): string {
  return s.replace(/(^|\s)((?:[가-힣] ){2,}[가-힣])(?=\s|$)/g, (_, pre: string, run: string) => pre + run.replace(/ /g, ''));
}
