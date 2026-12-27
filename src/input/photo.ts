// 사진 넣기 (F1). 돌아간 사진은 사용자가 돌린 각도대로 바로 세워서 엔진에 넘긴다.
// 원본 사진은 읽기 전까지만 기기에 두고, 다 읽으면 줄인 사진으로 바꾼다 (N1, 설계 D15).

/** 남기는 사진의 긴 변. 글자를 견줘 볼 수 있으면서 한 장이 0.3MB 안팎인 크기 */
const KEEP_LONG_SIDE = 1600;

/** 비교용으로 남길 작은 사진. 만들지 못하면 사진 없이 간다 */
export async function smallPhoto(page: HTMLCanvasElement, turned: number): Promise<Blob | null> {
  const k = Math.min(1, KEEP_LONG_SIDE / Math.max(page.width, page.height));
  const small = await rotatedCanvas(page, turned, k);
  return new Promise((res) => small.toBlob(res, 'image/jpeg', 0.72));
}

export async function rotatedCanvas(file: Blob | HTMLCanvasElement, quarterTurns: number, scale = 1): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
  const turns = ((quarterTurns % 4) + 4) % 4;
  const swap = turns % 2 === 1;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  return canvas;
}
