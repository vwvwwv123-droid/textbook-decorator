import { describe, expect, it } from 'vitest';
import { ocrParagraphs, trimNoise, type OcrLine } from './ocrLines';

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
