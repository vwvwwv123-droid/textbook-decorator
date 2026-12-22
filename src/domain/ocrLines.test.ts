import { describe, expect, it } from 'vitest';
import { arrangeLines, missedLines, ocrParagraphs, trimNoise, type OcrLine } from './ocrLines';

const l = (text: string, top: number, confidence = 90): OcrLine => ({ text, top, bottom: top + 20, confidence });

describe('ocrParagraphs', () => {
  it('줄 사이가 벌어지면 새 문단', () => {
    expect(ocrParagraphs([l('가나다', 0), l('라마바', 28), l('사아자', 80)])).toEqual(['가나다\n라마바', '사아자']);
  });
  it('신뢰도 낮은 줄은 버림', () => {
    expect(ocrParagraphs([l('tv ly ho', 0, 20), l('본문입니다', 28)])).toEqual(['본문입니다']);
  });
  it('앞뒤 세로줄 잡음 지우기', () => {
    expect(trimNoise('| 노드나 버킷의 수가 |')).toBe('노드나 버킷의 수가');
  });
});

describe('arrangeLines', () => {
  const at = (text: string, top: number, left: number, right: number, confidence = 90): OcrLine => ({ text, top, bottom: top + 20, left, right, confidence });
  const texts = (ls: OcrLine[]) => arrangeLines(ls).map((x) => x.text);
  it('한 단이면 위에서 아래 순서로', () => {
    expect(texts([at('둘째 줄', 30, 100, 500), at('첫째 줄', 0, 100, 500)])).toEqual(['첫째 줄', '둘째 줄']);
  });
  it('두 단이면 OCR 순서 그대로 (왼쪽 단 다음 오른쪽 단)', () => {
    const ls = [at('왼1', 0, 0, 400), at('왼2', 30, 0, 400), at('오1', 0, 450, 850), at('오2', 30, 450, 850)];
    expect(texts(ls)).toEqual(['왼1', '왼2', '오1', '오2']);
  });
  it('본문 바깥의 흐린 줄은 버리고 또렷한 옆 메모는 남긴다', () => {
    expect(texts([at('본문', 0, 200, 800), at('잘린 글', 10, 0, 90, 60), at('옆 메모', 20, 850, 950, 92)])).toEqual(['본문', '옆 메모']);
  });
});

it('missedLines: 겹치지 않는 또렷한 한글 줄만 빠진 줄로 더한다', () => {
  const at = (text: string, top: number, confidence: number): OcrLine => ({ text, top, bottom: top + 20, left: 0, right: 400, confidence });
  const extra = missedLines([at('본문', 100, 90)], [at('3.5 일관된 해싱', 0, 80), at('본문', 102, 95), at('흐림 글자', 200, 40), at('|| 7', 300, 90)]);
  expect(extra.map((l) => l.text)).toEqual(['3.5 일관된 해싱']);
});
