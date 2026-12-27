// 데이터 모델 (설계 3장). 화면·저장·엔진 코드를 모른다.
import type { UsageRecord } from './cost';
import type { Cover } from './cover';
import type { PaperLook } from './paper';
import type { ThemeId } from './themes';

/** 교재 한 부분. 엔진이 읽은 글을 이 칸들로 나눈다 (F4) */
export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'note'; title: string; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'math'; text: string }
  | { kind: 'figure'; caption: string; image?: Blob }; // image는 전자책 속 그림

/** 해설 상자 (F9, 유료 엔진만). 원문 칸 번호에 붙는다 */
export interface Explanation {
  afterBlock: number;
  text: string;
}

export type EngineName = 'free' | 'claude';
export type SourceKind = 'photo' | 'pdf' | 'epub';

/** 형광펜 색 */
export type MarkColor = 'yellow' | 'pink' | 'blue';

/** 저장되는 문서 한 개. 원본 사진은 저장하지 않는다 (N1) */
export interface Doc {
  id: string;
  title: string;
  createdAt: string; // ISO
  source: SourceKind;
  engine: EngineName;
  pages: number;
  blocks: Block[];
  explanations: Explanation[];
  /** 장마다 토큰·비용 (유료 엔진, F10) */
  usage?: UsageRecord[];
  /** 엔진이 읽은 글자 그대로 (원문 대조, F8). M3 전에 만든 문서에는 없다 */
  originalText?: string;
  /** 고른 테마. 없으면 기본 테마 (F5) */
  theme?: ThemeId;
  /** 인쇄 종이 설정. 책마다 글 길이가 달라서 책에 붙인다 */
  paper?: PaperLook;
  /** 책장에 보이는 표지. 없으면 기본 표지 */
  cover?: Cover;
  /** 전자책의 장 (시작하는 칸 번호) */
  chapters?: { block: number; title: string }[];
  /** 형광펜: "칸번호:문장번호" → 색. 글과 따로 저장해 원문을 건드리지 않는다 */
  marks?: Record<string, MarkColor>;
}
