// 유료 엔진: Claude API — 자리만 만들어 둔다 (M4에서 구현, 출시 전 필수 교체: 설계 D2)
import type { Engine } from './types';

export const claudeEngine: Engine = {
  name: 'claude',
  label: '유료 엔진 (Claude API) — 준비 중',
  canExplain: true,
  async read() {
    throw new Error('유료 엔진은 아직 연결하지 않았어요 (M4). 출시 전에는 반드시 연결해야 해요.');
  },
};
