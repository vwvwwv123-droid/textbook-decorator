// 사진 넣기 (F1). 돌아간 사진은 사용자가 돌린 각도대로 바로 세워서 엔진에 넘긴다.
// 원본 사진은 읽기 전까지만 기기에 두고, 다 읽으면 지운다 (N1).

export async function rotatedCanvas(file: Blob, quarterTurns: number): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const turns = ((quarterTurns % 4) + 4) % 4;
  const swap = turns % 2 === 1;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? bmp.height : bmp.width;
  canvas.height = swap ? bmp.width : bmp.height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  return canvas;
}
