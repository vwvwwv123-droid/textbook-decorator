import { describe, expect, it } from 'vitest';
import { joinLines, plainText, toBlocks } from './structure';

describe('toBlocks (F4)', () => {
  it('짧은 번호 줄은 제목', () => {
    expect(toBlocks(['3.5 일관된 해싱'])).toEqual([{ kind: 'heading', level: 2, text: '3.5 일관된 해싱' }]);
  });
  it('줄바꿈으로 끊긴 문장은 한 문단으로 잇는다', () => {
    expect(toBlocks(['일관된 해싱은 분산 시스템에서\n데이터를 분배하는 방식입니다.'])).toEqual([
      { kind: 'paragraph', text: '일관된 해싱은 분산 시스템에서 데이터를 분배하는 방식입니다.' },
    ]);
  });
  it('코드 같은 줄이 반 이상이면 코드 상자, 줄바꿈 유지', () => {
    const code = 'function getNode(key, numNodes) {\n    const hashValue = hashFunction(key);\n    return hashValue % numNodes;\n}';
    expect(toBlocks([code])).toEqual([{ kind: 'code', text: code }]);
  });
  it('붙어 있는 코드 문단은 한 상자로 합친다', () => {
    const b = toBlocks(['// 예시', 'const key = 17;']);
    expect(b).toEqual([{ kind: 'code', text: '// 예시\nconst key = 17;' }]);
  });
  it('긴 문장은 번호로 시작해도 제목이 아니다', () => {
    const b = toBlocks(['3 서버가 하나 다운되면 시계 방향으로 다음 서버가 고장 난 서버의 작업까지 떠안아야 합니다.']);
    expect(b[0]!.kind).toBe('paragraph');
  });
  it('숫자로 시작해도 문장으로 끝나면 제목이 아니다 (B5)', () => {
    expect(toBlocks(['3 대의 서버가 모두 멈췄다.', '1. 다음 중 옳은 것은?']).map((b) => b.kind)).toEqual(['paragraph', 'paragraph']);
  });
  it('번호가 없어도 제목인 말 (B5)', () => {
    expect(toBlocks(['서론', 'Chapter 3', 'Chapter 3 Hashing', '3장']).map((b) => b.kind)).toEqual(Array(4).fill('heading'));
    expect(toBlocks(['서론에서 말한 것', 'Part of the system']).map((b) => b.kind)).toEqual(Array(2).fill('paragraph'));
  });
  it('빈 문단은 버린다', () => {
    expect(toBlocks(['', '  \n '])).toEqual([]);
  });
});

describe('joinLines / plainText', () => {
  it('여러 빈칸을 하나로', () => expect(joinLines(['a  b', ' c '])).toBe('a b c'));
  it('칸 목록을 원문 글자로', () => {
    expect(plainText([{ kind: 'heading', level: 2, text: '제목' }, { kind: 'note', title: '노트', text: '내용' }])).toBe('제목\n노트\n내용');
  });
});
