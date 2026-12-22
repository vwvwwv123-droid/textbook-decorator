import { describe, expect, it } from 'vitest';
import { checkPdf, epubIsProtected } from './drm';

const enc = (s: string) => new TextEncoder().encode(s);

describe('checkPdf (F3)', () => {
  it('보통 PDF는 통과', () => {
    expect(checkPdf(enc('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'))).toEqual({ ok: true });
  });
  it('trailer에 /Encrypt가 있으면 보호 파일로 거절', () => {
    expect(checkPdf(enc('%PDF-1.7\ntrailer\n<< /Root 1 0 R /Encrypt 5 0 R >>\n%%EOF'))).toEqual({ ok: false, reason: 'protected' });
  });
  it('xref 스트림 사전의 /Encrypt<<...>> 형태도 거절', () => {
    expect(checkPdf(enc('%PDF-1.7\n9 0 obj\n<< /Type /XRef /Encrypt<< /Filter /Standard >> >>'))).toEqual({ ok: false, reason: 'protected' });
  });
  it('/EncryptMetadata 같은 다른 이름은 오탐하지 않음', () => {
    expect(checkPdf(enc('%PDF-1.7\n<< /EncryptMetadata false >>'))).toEqual({ ok: true });
  });
  it('PDF가 아니면 거절', () => {
    expect(checkPdf(enc('hello'))).toEqual({ ok: false, reason: 'not-pdf' });
  });
});

describe('EPUB 보호 감지', () => {
  const xml = (alg: string) => `<encryption><enc:EncryptedData><enc:EncryptionMethod Algorithm="${alg}"/></enc:EncryptedData></encryption>`;
  it('본문 암호는 거절, 글꼴만 가린 것은 통과', () => {
    expect(epubIsProtected(xml('http://www.w3.org/2001/04/xmlenc#aes256-cbc'))).toBe(true);
    expect(epubIsProtected(xml('http://www.idpf.org/2008/embedding'))).toBe(false);
    expect(epubIsProtected('<encryption/>')).toBe(false);
  });
});
