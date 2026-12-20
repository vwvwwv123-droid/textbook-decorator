// 엔진 약속 (설계 D3). 이 약속만 지키면 무료 ↔ 유료를 바꿔 끼울 수 있다.
import type { Block, EngineName, Explanation } from '../domain/types';

/** 사진 한 장 또는 PDF를 그림으로 바꾼 한 쪽 */
export type PageImage = Blob | HTMLCanvasElement;

export type Progress = (ratio: number, label: string) => void;

export interface Engine {
  name: EngineName;
  label: string;
  /** 해설을 만들 수 있나 (무료 엔진은 false) */
  canExplain: boolean;
  read(page: PageImage, onProgress?: Progress): Promise<Block[]>;
  explain?(blocks: Block[]): Promise<Explanation[]>;
}
