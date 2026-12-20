// 엔진 약속 (설계 D3). 이 약속만 지키면 무료 ↔ 유료를 바꿔 끼울 수 있다.
import type { UsageRecord } from '../domain/cost';
import type { Block, EngineName, Explanation } from '../domain/types';

/** 사진 한 장 또는 PDF를 그림으로 바꾼 한 쪽 */
export type PageImage = Blob | HTMLCanvasElement;

export type Progress = (ratio: number, label: string) => void;

/** 엔진이 읽은 결과. original은 칸으로 나누기 전 글자 그대로 (원문 대조용, F8) */
export interface ReadResult {
  blocks: Block[];
  original: string;
  /** 해설 (유료 엔진). afterBlock은 이 쪽 blocks 안의 번호 */
  explanations?: Explanation[];
  /** 토큰·비용 (유료 엔진, F10) */
  usage?: UsageRecord;
}

export interface Engine {
  name: EngineName;
  label: string;
  /** 해설을 만들 수 있나 (무료 엔진은 false) */
  canExplain: boolean;
  read(page: PageImage, onProgress?: Progress): Promise<ReadResult>;
  explain?(blocks: Block[]): Promise<Explanation[]>;
}
