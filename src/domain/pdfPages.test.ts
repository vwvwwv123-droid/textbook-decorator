import { describe, expect, it } from 'vitest';
import { readTextPages, trimPages, type PdfPage } from './pdfPages';
import { plainText } from './structure';
import { verify } from './verify';

type L = [text: string, y: number, h?: number, x?: number, w?: number];
const page = (...lines: L[]): PdfPage => ({ bottom: 0, top: 800, items: lines.map(([str, y, h = 12, x = 60, w = 480]) => ({ str, x, y, w, h, eol: true })) });
const read = (...pages: PdfPage[]) => readTextPages(trimPages(pages)).map((r) => r!);
const body = (n: number): L[] => [[`${n}번째 쪽의 본문 첫 줄이 여기에`, 600], [`이어지고 ${n}번째 문장이 끝난다.`, 585, 12, 60, 200]];

describe('trimPages (B3)', () => {
  it('머리글과 쪽 번호를 빼고, 뺀 것을 알려 준다', () => {
    const r = trimPages([11, 12, 13].map((n) => page(['제3장 분산 시스템', 770, 9], ...body(n), [`- ${n} -`, 30, 9])));
    expect(r.map((p) => p.lines.length)).toEqual([2, 2, 2]);
    expect(r[1]!.trimmed).toEqual(['제3장 분산 시스템', '- 12 -']);
  });
  it('머리글에 붙은 쪽 번호도 뺀다', () => {
    const r = trimPages([11, 12, 13].map((n) => page([`분산 시스템 ${n}`, 770, 9], ...body(n))));
    expect(r.every((p) => p.lines.length === 2)).toBe(true);
  });
  it('쪽마다 하나씩 있는 문제 제목과 본문 가운데의 반복은 지킨다', () => {
    const r = trimPages([1, 2, 3].map((n) => page([`문제 ${n}`, 770, 12], ...body(n), ['다음 물음에 답하시오.', 400])));
    expect(r.every((p) => p.trimmed.length === 0)).toBe(true);
  });
  it('쪽을 따라 커지지 않는 숫자는 쪽 번호가 아니다', () => {
    const r = trimPages([5, 90, 14].map((n) => page(...body(n), [String(n), 30, 9])));
    expect(r.every((p) => p.trimmed.length === 0)).toBe(true);
  });
});

describe('readTextPages', () => {
  it('다음 쪽으로 이어지는 문장을 잇고, 글자는 그대로다 (B4)', () => {
    const r = read(page(['일관된 해싱은 서버가 늘거나', 100]), page(['줄어도 옮길 데이터가 적다.', 700, 12, 60, 300], ['새 문단이다.', 650]));
    expect(r[0]!.blocks).toEqual([{ kind: 'paragraph', text: '일관된 해싱은 서버가 늘거나 줄어도 옮길 데이터가 적다.' }]);
    expect(r[1]!.blocks).toHaveLength(1);
    expect(verify(r.map((x) => x.original).join('\n'), r.map((x) => plainText(x.blocks)).join('\n')).ok).toBe(true);
  });
  it.each<[string, L, L]>([
    ['문장이 끝났으면', ['서버가 멈췄다.', 100], ['다음 이야기', 700]],
    ['줄을 다 채우지 않았으면', ['그림 설명', 100, 12, 60, 80], ['다음 이야기', 700]],
    ['들여쓰기로 시작하면', ['끝나지 않은 줄', 100], ['다음 이야기', 700, 12, 80]],
    ['글자 크기가 다르면', ['끝나지 않은 줄', 100], ['다음 이야기', 700, 10]],
  ])('%s 잇지 않는다', (_, a, b) => {
    const wide: L = ['여기는 넓은 본문 줄이다.', 300];
    expect(read(page(wide, a), page(b, wide))[1]!.blocks.length).toBe(2);
  });
  it('스캔한 쪽을 건너뛰어 잇지 않는다', () => {
    const [a, b] = trimPages([page(['끝나지 않은 줄', 100]), page(['다음 이야기', 700])]);
    expect(readTextPages([a!, null, b!])[2]!.blocks).toHaveLength(1);
  });
  it('본문보다 큰 짧은 줄은 제목 (B5)', () => {
    const r = read(page(['해싱이란 무엇인가?', 750, 20], ...body(1), ['작은 제목', 500, 14]));
    expect(r[0]!.blocks.map((b) => (b.kind === 'heading' ? b.level : b.kind))).toEqual([1, 'paragraph', 3]);
  });
});
