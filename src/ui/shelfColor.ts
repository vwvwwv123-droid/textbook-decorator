// 책장 색을 화면에 입힌다
import { shelfLook } from '../domain/reading';

export function applyShelfColor(color: string) {
  const look = shelfLook(color);
  for (const [k, v] of Object.entries({ '--home-bg': look.bg, '--home-ink': look.ink, '--home-shelf': look.shelf })) document.documentElement.style.setProperty(k, v);
}
