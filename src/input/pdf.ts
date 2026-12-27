// PDF 넣기 (F2·F3)
// 1) 보호(DRM·암호) 검사 → 거절  2) 글자가 들어 있는 쪽은 바로 꺼냄  3) 글자 없는 쪽(스캔)은 사진과 똑같이 엔진에 맡김
import { getDocument, GlobalWorkerOptions, PasswordException } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { checkPdf, PDF_MESSAGES } from '../domain/drm';
import { toParagraphs, type PdfItem } from '../domain/pdfLines';
import { toBlocks } from '../domain/structure';
import type { Progress } from '../engine/types';
import type { Draft } from './draft';
import { InputError } from './error';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPdf(file: Blob, signal: AbortSignal, onProgress?: Progress): Promise<Draft> {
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

  const drafts: Draft['drafts'] = [];
  for (let n = 1; n <= pdf.numPages && !signal.aborted; n++) {
    onProgress?.((n - 1) / pdf.numPages, `${n}/${pdf.numPages}쪽 여는 중`);
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items: PdfItem[] = content.items.flatMap((it) =>
      'str' in it ? [{ str: it.str, y: it.transform[5] ?? 0, h: it.height, eol: it.hasEOL }] : []);
    const paragraphs = toParagraphs(items);

    if (paragraphs.join('').trim().length >= 20) {
      drafts.push({ reading: { blocks: toBlocks(paragraphs), original: paragraphs.join('\n') } });
    } else {
      // 글자가 거의 없다 = 스캔한 쪽 → 사진으로 만들어 두고 나중에 읽는다
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      const photo = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.95));
      if (!photo) throw new InputError('PDF를 그림으로 바꾸지 못했어요. 기기의 메모리가 부족할 수 있어요.');
      drafts.push({ photo, turns: 0 });
    }
  }
  return { title: '', source: 'pdf', pages: pdf.numPages, drafts };
}
