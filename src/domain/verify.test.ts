import { describe, expect, it } from 'vitest';
import { encodeHidden } from './watermark';
import { sentences, verify } from './verify';

const original = '3.5 일관된 해싱\n일관된 해싱은 분산 시스템에서 데이터를 분배합니다. 노드를 추가해도 일부만 옮깁니다.';

describe('원문 대조 (F8)', () => {
  it('띄어쓰기·줄바꿈만 다르면 같다고 본다', () => {
    expect(verify(original, '3.5일관된 해싱\n일관된 해싱은 분산 시스템에서\n데이터를 분배합니다.\n노드를 추가해도 일부만 옮깁니다.').ok).toBe(true);
  });
  it('숨은 워터마크 글자는 무시', () => {
    expect(verify(original, original + encodeHidden('abc')).ok).toBe(true);
  });
  it('글자 하나가 바뀌면 그 문장을 "바뀜"으로', () => {
    const r = verify(original, original.replace('일부만', '전부'));
    expect(r).toEqual({ ok: false, sentences: 3, changes: [{ kind: 'changed', original: '노드를 추가해도 일부만 옮깁니다.', shown: '노드를 추가해도 전부 옮깁니다.' }] });
  });
  it('문장이 빠지면 "빠짐"', () => {
    const r = verify(original, '3.5 일관된 해싱\n노드를 추가해도 일부만 옮깁니다.');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.changes).toEqual([{ kind: 'missing', original: '일관된 해싱은 분산 시스템에서 데이터를 분배합니다.' }]);
  });
  it('없던 문장이 생기면 "더해짐"', () => {
    const r = verify(original, original + '\n쉽게 말하면 이사를 줄이는 방법입니다.');
    if (r.ok) throw new Error('달라야 함');
    expect(r.changes).toEqual([{ kind: 'added', shown: '쉽게 말하면 이사를 줄이는 방법입니다.' }]);
  });
  it('문장 나누기', () => expect(sentences('가. 나? 다!\n라')).toEqual(['가.', '나?', '다!', '라']));
});
