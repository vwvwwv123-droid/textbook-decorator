// 글 덩어리 → 칸(Block) 나누기 (F4)
// 무료 엔진과 PDF 글자 꺼내기는 "문단 글자"만 준다. 여기서 제목·코드·본문을 규칙으로 나눈다.
// 유료 엔진은 처음부터 칸을 나눠 주므로 이 규칙을 쓰지 않는다.
import type { Block } from './types';

/** "3.5 일관된 해싱", "3장 분산 시스템" 같은 짧은 줄 */
const HEADING = /^(\d+(\.\d+)*\.?|제?\s*\d+\s*장)\s+\S.{0,40}$/;
const CODE_HINTS = [/[{};]\s*$/, /^\s*\/\//, /=>/, /\b(function|const|let|var|return|class|def|import)\b/, /^\s*}\s*$/];

export function looksLikeCode(line: string): boolean {
  return CODE_HINTS.some((re) => re.test(line));
}

/** 줄바꿈으로 끊긴 문장을 한 문단으로 잇는다. 한글 사이 줄바꿈은 띄어쓰기로 본다 */
export function joinLines(lines: string[]): string {
  return lines.map((l) => l.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

/** 문단 글자 목록(문단 안 줄은 \n) → 칸 목록 */
export function toBlocks(paragraphs: string[]): Block[] {
  const out: Block[] = [];
  for (const para of paragraphs) {
    const lines = para.split('\n').filter((l) => l.trim());
    if (lines.length === 0) continue;
    const first = lines[0]!.trim();
    if (lines.length === 1 && HEADING.test(first)) {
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
