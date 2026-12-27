import { describe, expect, it } from 'vitest';
import { toLines, toParagraphs, type PdfItem } from './pdfLines';

const texts = (items: PdfItem[]) => toParagraphs(toLines(items)).map((p) => p.text);

const line = (str: string, y: number, h = 12): PdfItem => ({ str, y, h, eol: true });

describe('toParagraphs (F2)', () => {
  it('줄 간격이 벌어지면 새 문단', () => {
    const items = [line('첫 문단 1줄', 700), line('첫 문단 2줄', 685), line('둘째 문단', 650), line('둘째 문단 2줄', 635)];
    expect(texts(items)).toEqual(['첫 문단 1줄\n첫 문단 2줄', '둘째 문단\n둘째 문단 2줄']);
  });
  it('글자 크기가 바뀌면 새 문단 (제목)', () => {
    const items = [line('3.5 일관된 해싱', 720, 20), line('본문 1줄', 700), line('본문 2줄', 685)];
    expect(texts(items)).toEqual(['3.5 일관된 해싱', '본문 1줄\n본문 2줄']);
  });
  it('한 줄이 여러 조각이면 이어 붙인다', () => {
    const items: PdfItem[] = [{ str: '일관된 ', y: 700, h: 12, eol: false }, { str: '해싱', y: 700, h: 12, eol: true }];
    expect(texts(items)).toEqual(['일관된 해싱']);
  });
  it('짧은 문단이 많아 문단 사이 간격이 더 흔해도 나눈다', () => {
    const items = [line('제목', 760), line('본문', 720), line('코드1', 680), line('코드2', 660), line('코드3', 640)];
    expect(texts(items)).toEqual(['제목', '본문', '코드1\n코드2\n코드3']);
  });
  it('빈 조각만 있으면 빈 목록', () => {
    expect(texts([{ str: '', y: 0, h: 0, eol: true }])).toEqual([]);
  });
});
