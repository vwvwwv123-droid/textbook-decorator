// 데이터 모델 (설계 3장). 화면·저장·엔진 코드를 모른다.
import type { UsageRecord } from './cost';
import type { Cover } from './cover';
import type { PaperLook } from './paper';
import type { ThemeId } from './themes';

/** 교재 한 부분. 엔진이 읽은 글을 이 칸들로 나눈다 (F4). I: 그림을 담는 방법 */
type BlockWith<I> =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'note'; title: string; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'math'; text: string }
  | { kind: 'figure'; caption: string; image?: I }; // image는 전자책 속 그림
export type Block = BlockWith<Blob>;

/** 엔진이 만든 해설 (F9, 유료 엔진만). afterBlock은 그 쪽 안의 칸 순서 */
export interface Explanation {
  afterBlock: number;
  text: string;
}

export type EngineName = 'free' | 'claude';
export type SourceKind = 'photo' | 'pdf' | 'epub';

/** 형광펜 색 */
export type MarkColor = 'yellow' | 'pink' | 'blue';

// ---- 저장하는 모양 (점검 보고서 7-1). 책 정보·쪽·그림·형광펜을 따로 둔다 ----

/** 책장에 필요한 것만. 책장은 이것만 읽는다 */
export interface Book {
  id: string;
  title: string;
  createdAt: string; // ISO
  source: SourceKind;
  engine: EngineName;
  /** 쪽 수. 전자책은 장 수 */
  pages: number;
  /** 고른 테마. 없으면 기본 테마 (F5) */
  theme?: ThemeId;
  /** 인쇄 종이 설정. 책마다 글 길이가 달라서 책에 붙인다 */
  paper?: PaperLook;
  /** 책장에 보이는 표지. 없으면 기본 표지 */
  cover?: Cover;
  /** 읽던 곳: "칸 번호:문장 순서" */
  place?: string;
  /** 마지막으로 읽은 때 (ISO) */
  readAt?: string;
}

/** 칸 번호 "쪽.칸"은 한 번 정하면 바뀌지 않는다. 쪽을 끼워 넣어도 형광펜이 제자리에 있다 */
export type StoredBlock = BlockWith<string> & { id: string };
/** 해설. 칸 번호에 붙는다 */
export interface Note { after: string; text: string }

export interface PageRecord {
  /** "책/쪽" */
  id: string;
  order: number;
  /** waiting: 아직 안 읽음, failed: 읽지 못함. 둘 다 사진이 그림 표에 남아 있다 */
  status: 'done' | 'waiting' | 'failed';
  error?: string;
  /** 사진을 시계 방향으로 돌린 횟수 */
  turns?: number;
  blocks: StoredBlock[];
  /** 엔진이 읽은 글자 그대로 (원문 대조, F8). M3 전에 만든 책에는 없다 */
  original?: string;
  notes: Note[];
  /** 토큰·비용 (유료 엔진, F10). 실패한 요청도 돈이 들면 남긴다 */
  usage: UsageRecord[];
  /** 이 쪽에서 시작하는 장 (전자책) */
  chapters?: { block: string; title: string }[];
}
/** 전자책 그림, 아직 못 읽은 쪽의 사진. 다 읽은 쪽의 사진은 지운다 */
export interface ImageRecord { id: string; blob: Blob }
/** 형광펜. 글과 따로 저장해 원문을 건드리지 않는다. text는 칠한 글자 */
export interface MarkRecord { id: string; color: MarkColor; text: string }

/** 책 한 권을 이루는 기록 전부 */
export interface Bundle { book: Book; pages: PageRecord[]; images: ImageRecord[]; marks: MarkRecord[] }

// ---- 화면이 쓰는 모양 ----

/** 못 읽은 쪽이 빠진 자리. at: 이 칸 앞에 들어갈 쪽이다 */
export interface Gap { at: number; pages: PageRecord[] }

/** 기록을 모아 만든 책 한 권. 읽기·인쇄 화면이 쓴다 */
export interface Doc extends Book {
  blocks: (Block & { id: string })[];
  notes: Note[];
  usage: UsageRecord[];
  originalText?: string;
  /** 전자책의 장 (시작하는 칸 순서) */
  chapters?: { block: number; title: string }[];
  /** "칸 번호:문장 순서" → 색 */
  marks: Record<string, MarkColor>;
  gaps: Gap[];
}
