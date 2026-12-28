// 데이터 모델 (설계 3장). 화면·저장·엔진 코드를 모른다.
import type { UsageRecord } from './cost';
import type { Cover } from './cover';
import type { PaperLook } from './paper';
import type { ReaderLook } from './reading';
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
export type MarkColor = 'yellow' | 'pink' | 'blue' | 'green';
/** 낱말에 하는 표시: 형광펜, 밑줄, 물결, 별표 */
export type PenKind = 'hl' | 'ul' | 'wave' | 'star';
/** 문장의 from번째 글자부터 to번째 앞까지 */
export interface Pen { from: number; to: number; kind: PenKind; color: MarkColor }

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
  /** 본문 꾸미기: 글꼴, 종이, 제목 모양. 없으면 기본 모양 */
  look?: ReaderLook;
  /** 인쇄 종이 설정. 책마다 글 길이가 달라서 책에 붙인다 */
  paper?: PaperLook;
  /** 책장에 보이는 표지. 없으면 기본 표지 */
  cover?: Cover;
  /** 카테고리 번호. 지운 카테고리면 나누지 않은 책으로 본다 */
  cat?: string | undefined;
  /** 책장 맨 앞에 고정 */
  pin?: boolean;
  /** 마지막으로 펼친 곳까지의 글자 비율 (0~1). 얼마나 읽었는지와는 달라서 화면에 보이지 않는다 */
  progress?: number;
  /** 읽던 곳: "칸 번호:문장 순서" */
  place?: string;
  /** false면 읽은 뒤 교재 사진을 남기지 않는다 */
  keepPhotos?: boolean;
  /** 마지막으로 읽은 때 (ISO) */
  readAt?: string;
}

/** 칸 번호 "쪽.칸"은 한 번 정하면 바뀌지 않는다. 쪽을 끼워 넣어도 형광펜이 제자리에 있다 */
export type StoredBlock = BlockWith<string> & BlockInfo;
/** 편집에서 고른 모양: 본문, 제목, 상자 */
export type Shape = 'text' | 'head' | 'box';
/** before: 직접 고친 칸의 원래 글자. mine: 교재에 없는, 직접 쓴 글. gone: 뺀 그림. 직접 쓴 칸이 아니면 번호의 뒷자리가 교재에 나온 순서다 */
interface BlockInfo { id: string; before?: string; mine?: true; shape?: Shape; gone?: true }
export type DocBlock = Block & BlockInfo;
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
  /** 쪽마다 반복되어 뺀 줄 (머리글·쪽 번호) */
  trimmed?: string[];
  notes: Note[];
  /** 토큰·비용 (유료 엔진, F10). 실패한 요청도 돈이 들면 남긴다 */
  usage: UsageRecord[];
  /** 이 쪽에서 시작하는 장 (전자책) */
  chapters?: { block: string; title: string }[];
}
/** 전자책 그림, 교재 사진. 사진은 다 읽으면 줄여서 남긴다 */
export interface ImageRecord { id: string; blob: Blob }
/** 문장에 한 표시: 문장 전체 형광펜(color), 낱말 표시(pens), 메모. 하나는 있다. 글과 따로 저장해 원문을 건드리지 않는다. text는 표시한 문장 */
export interface MarkRecord { id: string; color?: MarkColor; memo?: string; pens?: Pen[]; text: string }

/** 책 한 권을 이루는 기록 전부 */
export interface Bundle { book: Book; pages: PageRecord[]; images: ImageRecord[]; marks: MarkRecord[] }

// ---- 화면이 쓰는 모양 ----

/** 못 읽은 쪽이 빠진 자리. at: 이 칸 앞에 들어갈 쪽이다 */
export interface Gap { at: number; pages: PageRecord[] }

/** 기록을 모아 만든 책 한 권. 읽기·인쇄 화면이 쓴다 */
export interface Doc extends Book {
  blocks: DocBlock[];
  /** 고치기 전, 읽은 그대로의 칸 (원문 대조용) */
  asRead: DocBlock[];
  /** 직접 고친 칸. after가 비면 통째로 뺀 칸이다 */
  edits: { id: string; before: string; after: string }[];
  /** 쪽마다 반복되어 뺀 줄 */
  trimmed: string[];
  /** 쪽 → 교재 사진 (다 읽은 쪽만) */
  photos: Map<string, { order: number; photo: Blob }>;
  notes: Note[];
  usage: UsageRecord[];
  originalText?: string;
  /** 전자책의 장 (시작하는 칸 순서) */
  chapters?: { block: number; title: string }[];
  /** "칸 번호:문장 순서" → 색 */
  marks: Record<string, MarkColor>;
  /** "칸 번호:문장 순서" → 낱말 표시 */
  pens: Record<string, Pen[]>;
  /** "칸 번호:문장 순서" → 메모 */
  memos: Record<string, string>;
  gaps: Gap[];
}
