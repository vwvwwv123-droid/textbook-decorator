import { describe, expect, it } from 'vitest';
import { mergeLine, type OcrWord } from './ocrMerge';

const w = (text: string, x0: number, x1: number, confidence: number): OcrWord => ({ text, confidence, x0, x1, y0: 0, y1: 20 });

describe('mergeLine', () => {
  it('영어로 착각한 한글은 한국어 전용 결과로 바꾼다', () => {
    const r = mergeLine('특정 ATO] 속해', [w('특정', 0, 40, 90), w('ATO]', 50, 110, 47), w('속해', 120, 160, 90)],
      [w('특정', 0, 40, 90), w('집', 50, 68, 80), w('합', 70, 88, 90), w('에', 90, 110, 97), w('속해', 120, 160, 90)]);
    expect(r.text).toBe('특정 집합에 속해');
  });
  it('진짜 영어는 그대로 (한국어 전용은 숫자를 내놓는다)', () => {
    expect(mergeLine('이는 server1 입니다', [w('이는', 0, 40, 90), w('server1', 50, 110, 60), w('입니다', 120, 160, 90)],
      [w('이는', 0, 40, 90), w('560/610', 50, 110, 80), w('입니다', 120, 160, 90)]).text).toBe('이는 server1 입니다');
  });
  it('한글이 없는 코드 줄은 건드리지 않는다', () => {
    expect(mergeLine('const key', [w('const', 0, 50, 40), w('key', 60, 90, 40)], [w('게', 0, 50, 90)]).text).toBe('const key');
  });
  it('줄의 원래 띄어쓰기를 지킨다', () => {
    expect(mergeLine('서버에 WF', [w('서', 0, 10, 90), w('버', 10, 20, 90), w('에', 20, 30, 90), w('WF', 40, 60, 30)], [w('활', 40, 60, 85)]).text).toBe('서버에 활');
  });
});
