import { describe, expect, it } from 'vitest';
import { blanks } from './review';
import { search } from './search';
import type { DocBlock } from './types';

const blocks: DocBlock[] = [
  { id: '1.0', kind: 'heading', level: 1, text: '일관된 해싱' },
  { id: '1.1', kind: 'paragraph', text: '서버가 늘어난다. 일관 된  해싱은 Hash Ring을 쓴다.' },
  { id: '1.2', kind: 'figure', caption: '해싱 그림' },
];

describe('search', () => {
  it('띄어쓰기가 달라도 찾고, 찾은 자리를 알려 준다', () => {
    const r = search(blocks, '일관된 해싱');
    expect(r.map((x) => x.at)).toEqual(['1.0:0', '1.1:1']);
    expect(r[1]!.text.slice(r[1]!.from, r[1]!.to)).toBe('일관 된  해싱');
  });
  it('대소문자를 가리지 않는다', () => expect(search(blocks, 'hashring')).toHaveLength(1));
  it('빈 말은 찾지 않고, 정한 수까지만 찾는다', () => {
    expect(search(blocks, ' ')).toEqual([]);
    expect(search(blocks, '해싱', 1)).toHaveLength(1);
  });
});

describe('blanks', () => {
  const text = '일관된 해싱은 서버가 5대에서 6대로 늘어도 데이터를 조금만 옮긴다.';
  const hidden = (round: number, t = text) => blanks(t, round).flatMap((p) => (typeof p === 'string' ? [] : [p.word]));
  const joined = (t: string, round: number) => blanks(t, round).map((p) => (typeof p === 'string' ? p : p.word)).join('');
  it('이어 붙이면 원래 글자와 같다', () => { for (let r = 0; r < 4; r++) expect(joined(text, r)).toBe(text); });
  it('붙은 말은 남기고 낱말만 가린다', () => {
    const all = [0, 1, 2, 3].flatMap((r) => hidden(r));
    expect(all).toContain('해싱');
    expect(all).toContain('데이터');
    expect(all).not.toContain('옮긴다');
  });
  it('이름은 가리고, 풀이하는 말은 반만 자르지 않는다', () => {
    const t = '광합성은 빛에너지를 관리하는 과정이다.';
    expect([...hidden(0, t), ...hidden(1, t)].sort()).toEqual(['광합성', '빛에너지']);
  });
  it('다음 번에는 다른 낱말을 가린다', () => expect(hidden(0)).not.toEqual(hidden(1)));
  it('고를 낱말이 없어도 하나는 가린다', () => {
    expect(hidden(0, '그리고 멈췄다.')).toHaveLength(1);
    expect(hidden(3, '빵.')).toEqual(['빵']);
    expect(blanks('...')).toEqual(['...']);
  });
});
