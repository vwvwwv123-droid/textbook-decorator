// 글 덩어리 → 칸(Block) 나누기 (F4)
// 무료 엔진과 PDF 글자 꺼내기는 "문단 글자"만 준다. 여기서 제목·코드·본문을 규칙으로 나눈다.
// 유료 엔진은 처음부터 칸을 나눠 주므로 이 규칙을 쓰지 않는다.
import type { Block } from './types';

/** "3.5 일관된 해싱", "3장 분산 시스템" 같은 짧은 줄 */
const NUMBERED = /^(\d+(\.\d+)*\.?|제?\s*\d+\s*장)\s+\S.{0,40}$/;
/** 번호 없이도 제목인 말 */
const NAMED = /^(서론|서문|머리말|들어가며|본론|결론|맺음말|마치며|요약|부록|참고\s?문헌|차례|목차|Introduction|Conclusion|Summary|References|제?\s*\d+\s*장|(Chapter|CHAPTER|Part|PART|Appendix|APPENDIX)\s+(\d+|[IVX]+|[A-Z])\b.{0,40})$/;
/** 문장으로 끝나면 번호로 시작해도 제목이 아니다 ("3 대의 서버가 모두 멈췄다.") */
const SENTENCE_END = /[.?!。]$/;
const CODE_HINTS = [/[{};]\s*$/, /^\s*\/\//, /=>/, /\b(function|const|let|var|return|class|def|import)\b/, /^\s*}\s*$/];

export function looksLikeCode(line: string): boolean {
  return CODE_HINTS.some((re) => re.test(line));
}

/** 줄바꿈으로 끊긴 문장을 한 문단으로 잇는다. 한글 사이 줄바꿈은 띄어쓰기로 본다 */
export function joinLines(lines: string[]): string {
  return lines.map((l) => l.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

/** 본문보다 얼마나 큰 글자인지로 제목 단계를 정한다. 제목이 아니면 0 */
function levelBySize(lines: string[], ratio: number): 0 | 1 | 2 | 3 {
  if (!(ratio >= 1.15) || lines.length > 2 || joinLines(lines).length > 60 || /[.。]$/.test(lines.at(-1)!.trim())) return 0;
  return ratio >= 1.5 ? 1 : ratio >= 1.25 ? 2 : 3;
}

/** 문단 목록(문단 안 줄은 \n) → 칸 목록. PDF는 글자 크기도 알아서 본문 크기(body)와 견준다 */
export function toBlocks(paragraphs: (string | { text: string; size: number })[], body = 0): Block[] {
  const out: Block[] = [];
  for (const para of paragraphs) {
    const lines = (typeof para === 'string' ? para : para.text).split('\n').filter((l) => l.trim());
    if (lines.length === 0) continue;
    const first = lines[0]!.trim();
    const big = typeof para === 'string' || !body ? 0 : levelBySize(lines, para.size / body);
    if (big && !lines.some(looksLikeCode)) {
      out.push({ kind: 'heading', level: big, text: joinLines(lines) });
      continue;
    }
    if (lines.length === 1 && !SENTENCE_END.test(first) && (NUMBERED.test(first) || NAMED.test(first))) {
      out.push({ kind: 'heading', level: first.split('.').length > 2 ? 3 : 2, text: first });
      continue;
    }
    const codeLines = lines.filter(looksLikeCode).length;
    if (codeLines / lines.length >= 0.5) {
      const text = lines.join('\n');
      const prev = out[out.length - 1];
      if (prev?.kind === 'code') prev.text += '\n' + text; // 붙어 있는 코드 문단은 한 상자로
      else out.push({ kind: 'code', text });
      continue;
    }
    out.push({ kind: 'paragraph', text: joinLines(lines) });
  }
  return out;
}

/** 칸 목록 → 비교용 원문 글자 (M3 원문 대조에서 쓴다) */
export function plainText(blocks: Block[]): string {
  return blocks
    .map((b) => (b.kind === 'note' ? b.title + '\n' + b.text : b.kind === 'figure' ? b.caption : b.text))
    .join('\n');
}
