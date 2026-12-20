// 무료 엔진: Tesseract.js (기기 안 OCR). 해설 없음. 개발용 (설계 D2)
// 한국어·영어 글자 데이터는 처음 한 번 인터넷에서 받는다.
import { createWorker, type Worker } from 'tesseract.js';
import { ocrParagraphs, type OcrLine } from '../domain/ocrLines';
import { toBlocks } from '../domain/structure';
import type { Engine, PageImage, Progress } from './types';

let worker: Promise<Worker> | null = null;
let report: Progress | undefined;

function getWorker(): Promise<Worker> {
  worker ??= createWorker(['kor', 'eng'], 1, {
    logger: (m) => report?.(m.progress, m.status === 'recognizing text' ? '글자 읽는 중' : '준비 중'),
  });
  return worker;
}

export const freeEngine: Engine = {
  name: 'free',
  label: '무료 엔진 (Tesseract)',
  canExplain: false,
  async read(page: PageImage, onProgress?: Progress) {
    report = onProgress;
    const w = await getWorker();
    const { data } = await w.recognize(page, {}, { text: true, blocks: true });
    report = undefined;
    const lines: OcrLine[] = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) => ({ text: cleanOcr(l.text.trim()), top: l.bbox.y0, bottom: l.bbox.y1, confidence: l.confidence }))));
    lines.sort((a, b) => a.top - b.top);
    const paragraphs = ocrParagraphs(lines); // 잡음 줄을 뺀 뒤의 글이 원문
    return { blocks: toBlocks(paragraphs), original: paragraphs.join('\n') };
  },
};

/** Tesseract는 한글 글자마다 빈칸을 넣는 경우가 있다: "일 관 된" → "일관된"
 *  한 글자 낱말이 3개 이상 이어질 때만 붙인다 ("할 수 없다"의 "수"는 그대로) */
export function cleanOcr(s: string): string {
  return s.replace(/(^|\s)((?:[가-힣] ){2,}[가-힣])(?=\s|$)/g, (_, pre: string, run: string) => pre + run.replace(/ /g, ''));
}
