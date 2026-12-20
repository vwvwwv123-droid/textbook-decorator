// PDF 넣기 (F2·F3)
// 1) 보호(DRM·암호) 검사 → 거절  2) 글자가 들어 있는 쪽은 바로 꺼냄  3) 글자 없는 쪽(스캔)은 그림으로 바꿔 엔진에 맡김
import { getDocument, GlobalWorkerOptions, PasswordException } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { checkPdf, PDF_MESSAGES } from '../domain/drm';
import { toParagraphs, type PdfItem } from '../domain/pdfLines';
import { toBlocks } from '../domain/structure';
import type { Block } from '../domain/types';
import type { Engine, Progress } from '../engine/types';

GlobalWorkerOptions.workerSrc = workerUrl;

export class InputError extends Error {}

export async function readPdf(file: Blob, engine: Engine, onProgress?: Progress): Promise<{ blocks: Block[]; original: string; pages: number; usedOcr: boolean }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkPdf(bytes);
  if (!check.ok) throw new InputError(PDF_MESSAGES[check.reason]);

  let pdf;
  try {
    pdf = await getDocument({ data: bytes }).promise;
  } catch (e) {
    if (e instanceof PasswordException) throw new InputError(PDF_MESSAGES.protected);
    throw new InputError('PDF를 열 수 없어요. 파일이 깨졌을 수 있어요.');
  }

  const blocks: Block[] = [];
  const original: string[] = [];
  let usedOcr = false;
  for (let n = 1; n <= pdf.numPages; n++) {
    onProgress?.((n - 1) / pdf.numPages, `${n}/${pdf.numPages}쪽`);
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items: PdfItem[] = content.items.flatMap((it) =>
      'str' in it ? [{ str: it.str, y: it.transform[5] ?? 0, h: it.height, eol: it.hasEOL }] : []);
    const paragraphs = toParagraphs(items);

    if (paragraphs.join('').trim().length >= 20) {
      blocks.push(...toBlocks(paragraphs));
      original.push(paragraphs.join('\n'));
    } else {
      // 글자가 거의 없다 = 스캔한 쪽 → 그림으로 그려서 엔진에 맡긴다
      usedOcr = true;
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      const r = await engine.read(canvas);
      blocks.push(...r.blocks);
      original.push(r.original);
    }
  }
  onProgress?.(1, '완료');
  return { blocks, original: original.join('\n'), pages: pdf.numPages, usedOcr };
}
