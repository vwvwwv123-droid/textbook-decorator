// 인쇄 종이 설정 (F6): 여백·글자 크기·자간·줄 간격. 글 내용은 건드리지 않는다.

export interface PaperLook {
  /** 양옆 여백 (mm) */
  side: number;
  /** 위아래 여백 (mm) */
  top: number;
  /** 글자 크기 (pt) */
  size: number;
  /** 자간 (글자 크기의 %). 빼면 좁아진다 */
  gap: number;
  /** 줄 간격 (글자 크기의 배수) */
  line: number;
}

export const PAPER: PaperLook = { side: 18, top: 18, size: 12, gap: 0, line: 1.85 };

/** 여백 5mm보다 좁으면 가정용 프린터가 가장자리를 찍지 못한다 */
export const PAPER_RANGES: readonly { key: keyof PaperLook; name: string; min: number; max: number; step: number; show: (v: number) => string }[] = [
  { key: 'side', name: '양옆 여백', min: 5, max: 40, step: 1, show: (v) => `${v}mm` },
  { key: 'top', name: '위아래 여백', min: 5, max: 40, step: 1, show: (v) => `${v}mm` },
  { key: 'gap', name: '자간', min: -8, max: 15, step: 0.5, show: (v) => (v === 0 ? '보통' : `${v > 0 ? '+' : ''}${v}%`) },
  { key: 'size', name: '글자 크기', min: 7, max: 20, step: 0.1, show: (v) => `${v}pt` },
  { key: 'line', name: '줄 간격', min: 1.2, max: 2.4, step: 0.05, show: (v) => String(v) },
];

/** 저장된 값이 없거나 이상하면(백업 파일 등) 쓸 수 있는 값으로 */
export function paperLook(saved: Partial<PaperLook> | undefined): PaperLook {
  const out = { ...PAPER };
  for (const { key, min, max } of PAPER_RANGES) {
    const v = saved?.[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  return out;
}

/** 자동으로 줄일 때 여기까지만. 더 줄이면 종이에서 읽기 힘들다 */
const TIGHT: PaperLook = { side: 10, top: 10, size: 8, gap: -4, line: 1.4 };

/** 지금 모양에서 조금씩 촘촘하게. t = 0이면 그대로, 1이면 가장 촘촘하게. 이미 더 촘촘한 값은 넓히지 않는다 */
export function squeeze(look: PaperLook, t: number): PaperLook {
  const out = { ...look };
  for (const { key, step } of PAPER_RANGES) {
    const from = look[key], to = TIGHT[key];
    if (from > to && t > 0) out[key] = Math.max(to, Number((Math.floor((from + (to - from) * t) / step + 1e-6) * step).toFixed(2)));
  }
  return out;
}

/** 한 장에 들어가면서 가장 덜 줄인 모양. 끝까지 줄여도 안 되면 null. count는 그 모양일 때의 장 수 */
export function fitOnePage(look: PaperLook, count: (l: PaperLook) => number): PaperLook | null {
  const STEPS = 40;
  if (count(squeeze(look, 1)) > 1) return null;
  let low = 0, high = STEPS; // high는 늘 한 장에 들어간다
  while (low < high) {
    const mid = (low + high) >> 1;
    if (count(squeeze(look, mid / STEPS)) > 1) low = mid + 1; else high = mid;
  }
  return squeeze(look, high / STEPS);
}
