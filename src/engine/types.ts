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
  /** 누운 사진을 엔진이 시계 방향으로 돌린 횟수. 남기는 사진도 똑같이 세운다 */
  turned?: number;
  /** 토큰·비용 (유료 엔진, F10) */
  usage?: UsageRecord;
}

/** 화면에 그대로 보여 줄 수 있는 읽기 오류 */
export class EngineError extends Error {
  constructor(message: string, readonly more: {
    /** 다음 쪽도 똑같이 실패할 문제 (키, 충전, 인터넷). 여기서 멈춘다 */
    stop?: boolean;
    /** 실패했지만 돈은 든 요청 */
    usage?: UsageRecord;
  } = {}) { super(message); }
}

export interface Engine {
  name: EngineName;
  label: string;
  /** 해설을 만들 수 있나 (무료 엔진은 false) */
  canExplain: boolean;
  read(page: PageImage, onProgress?: Progress): Promise<ReadResult>;
}
