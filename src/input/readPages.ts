// 아직 못 읽은 쪽을 한 장씩 읽고 바로 저장한다 (점검 보고서 7-2).
// 한 장이 실패해도 나머지는 계속 읽는다. 멈춰도 읽은 데까지는 남고, 나중에 이어서 읽는다.
import { fillPage, photoId } from '../domain/book';
import { EngineError, type Engine, type Progress } from '../engine/types';
import { pagePhoto, savePage, unreadPages } from '../store/db';
import { rotatedCanvas, smallPhoto } from './photo';

export interface ReadReport {
  read: number;
  failed: number;
  /** 다음 쪽도 똑같이 실패할 문제라서 멈췄다 */
  stopped?: string;
  /** 실패한 쪽의 이유 (마지막 것) */
  reason?: string;
}

const CANCELLED = Symbol('취소');

export async function readPages(book: string, engine: Engine, signal: AbortSignal, onProgress: Progress, keepPhotos: boolean): Promise<ReadReport> {
  const report: ReadReport = { read: 0, failed: 0 };
  const cancelled = new Promise<typeof CANCELLED>((res) => signal.addEventListener('abort', () => res(CANCELLED), { once: true }));
  const todo = await unreadPages(book);
  for (const [i, page] of todo.entries()) {
    if (signal.aborted) break;
    let made;
    try {
      const photo = await pagePhoto(page.id);
      if (!photo) throw new EngineError('이 쪽의 사진이 없어요. 쪽을 빼 주세요.');
      const canvas = await rotatedCanvas(photo, page.turns ?? 0).catch(() => { throw new EngineError('이 사진은 열 수 없어요.'); });
      const reading = engine.read(canvas, (p, t) => { if (!signal.aborted) onProgress((i + p) / todo.length, `${i + 1}/${todo.length}쪽 · ${t}`); });
      // 유료는 이미 보낸 쪽의 돈이 들었으니 답을 받아 저장한 뒤 멈춘다. 무료는 바로 멈춘다
      const r = await (engine.name === 'claude' ? reading : Promise.race([reading, cancelled]));
      if (r === CANCELLED) { reading.catch(() => {}); break; }
      if (r.blocks.length === 0 && !isBlank(canvas)) throw new EngineError('글자를 찾지 못했어요. 사진이 흐리거나 방향이 틀렸을 수 있어요.', r.usage ? { usage: r.usage } : {});
      made = fillPage(page, { ...r, usage: r.usage ? [r.usage] : [] });
      const small = keepPhotos && r.blocks.length ? await smallPhoto(canvas, r.turned ?? 0).catch(() => null) : null;
      if (small) made.images.push({ id: photoId(page.id), blob: small });
    } catch (e) {
      const { stop, usage } = e instanceof EngineError ? e.more : {};
      const error = e instanceof Error ? e.message : '이 쪽을 읽지 못했어요.';
      if (stop) return { ...report, stopped: error };
      await savePage({ ...page, status: 'failed', error, usage: usage ? [...page.usage, usage] : page.usage });
      report.failed++;
      report.reason = error;
      continue;
    }
    await savePage(made.page, made.images); // 저장 공간 문제는 여기서 밖으로 나가 전체가 멈춘다
    report.read++;
  }
  return report;
}

/** 아무것도 없는 빈 쪽 (스캔한 책의 뒷면). 못 읽은 것이 아니다 */
function isBlank(page: HTMLCanvasElement): boolean {
  const k = Math.min(1, 400 / page.width), small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(page.width * k));
  small.height = Math.max(1, Math.round(page.height * k));
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(page, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  let low = 255, high = 0;
  for (let i = 0; i < data.length; i += 4) { low = Math.min(low, data[i + 1]!); high = Math.max(high, data[i + 1]!); }
  return high - low < 24;
}
