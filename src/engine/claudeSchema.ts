// 유료 엔진 답의 모양 (구조화 출력). 무료 엔진만 쓸 때는 불러오지 않는다 (앱 크기 줄이기)
import { z } from 'zod';

export const PageSchema = z.object({
  transcript: z.string().describe('The page text copied exactly as printed, in reading order, one block per line. Do not fix, translate, summarize or reword anything.'),
  blocks: z.array(z.object({
    kind: z.enum(['heading', 'paragraph', 'note', 'code', 'math', 'figure']),
    level: z.number().int().describe('Heading level 1-3; 0 for other kinds'),
    title: z.string().describe('Note box title (e.g. "옮긴이 노트 모듈로 해싱이란"); empty for other kinds'),
    text: z.string().describe('Exact text of this block. Code and math keep their line breaks. Figure: the caption only.'),
  })),
  explanations: z.array(z.object({
    afterBlock: z.number().int().describe('Index in blocks after which this explanation is shown'),
    text: z.string().describe('Easy explanation in Korean for a beginner. Not part of the original.'),
  })),
});

export type Page = z.infer<typeof PageSchema>;
