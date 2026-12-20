// DRM·암호 PDF 감지 (F3, 설계 D5)
// 암호가 걸린 PDF는 파일 끝 trailer(또는 xref 스트림 사전)에 /Encrypt 항목이 있다.
// 사전 부분은 압축되지 않으므로 바이트에서 글자로 찾을 수 있다.
// 소유자 암호(인쇄·복사 금지만 걸린 것)도 /Encrypt가 있으므로 함께 거절한다.

export type PdfCheck = { ok: true } | { ok: false; reason: 'not-pdf' | 'protected' };

const ENCRYPT = /\/Encrypt[\s/<\[0-9]/;

export function checkPdf(bytes: Uint8Array): PdfCheck {
  const head = latin1(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) return { ok: false, reason: 'not-pdf' };
  if (ENCRYPT.test(latin1(bytes))) return { ok: false, reason: 'protected' };
  return { ok: true };
}

function latin1(bytes: Uint8Array): string {
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return s;
}

export const PDF_MESSAGES: Record<'not-pdf' | 'protected', string> = {
  'not-pdf': 'PDF 파일이 아니에요.',
  protected: '보호된(DRM·암호) 파일이라 처리할 수 없어요. 보호 장치를 풀어 쓰는 것은 저작권법 위반이에요.',
};
