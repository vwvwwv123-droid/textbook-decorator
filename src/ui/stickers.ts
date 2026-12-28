// 색이 있는 그림: 책 설정의 스티커 단추, 책장의 소품
import type { PropId } from '../domain/shelf';

const svg = (className: string, box: string, paths: string) => {
  const el = document.createElement('span');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="0 0 ${box}">${paths}</svg>`;
  return el;
};

const STICKERS = {
  title: '<path d="M9 39l3-11L32 8l8 8-20 20z" fill="#ffc83d"/><path d="M32 8l3-3a3 3 0 014 0l4 4a3 3 0 010 4l-3 3z" fill="#ff8fa3"/><path d="M9 39l3-11 8 8z" fill="#f7e2c0"/><path d="M9 39l1.300-5 3.700 3.700z" fill="#333"/>',
  cover: '<rect x="5" y="8" width="38" height="32" rx="2" fill="#f4f1ea"/><path d="M9 12h30v20H9z" fill="#8fc9f2"/><path d="M9 32l9-11 7 7 5-5 9 9z" fill="#4fa56d"/><circle cx="32" cy="17" r="3" fill="#ffd84a"/>',
  tag: '<path d="M5 22V8a3 3 0 013-3h14l21 21-17 17z" fill="#4fb286"/><circle cx="14" cy="14" r="3.500" fill="#fff"/><path d="M22 26l8 8M26 22l8 8" stroke="#dff3e8" stroke-width="2.500" stroke-linecap="round"/>',
  pin: '<path d="M24 29v14" stroke="#7d858e" stroke-width="3" stroke-linecap="round"/><path d="M16 5h16l-2 4v9l6 7v4H12v-4l6-7V9z" fill="#ef5545"/><path d="M20 9v9" stroke="#ffb0a6" stroke-width="3" stroke-linecap="round"/>',
  camera: '<path d="M6 14h9l3-6h12l3 6h9v26H6z" fill="#4a5360"/><circle cx="24" cy="26" r="9" fill="#dfe6ee"/><circle cx="24" cy="26" r="5" fill="#5b8def"/><circle cx="37" cy="19" r="2" fill="#ffd84a"/>',
  palette: '<path d="M24 6C12 6 4 14 4 24s8 18 18 18c4 0 5-3 3-6s0-6 4-6h7c5 0 8-3 8-8C44 13 36 6 24 6z" fill="#e8c9a0"/><circle cx="14" cy="22" r="3.500" fill="#ef5545"/><circle cx="20" cy="14" r="3.500" fill="#ffc83d"/><circle cx="30" cy="14" r="3.500" fill="#4fb286"/><circle cx="37" cy="21" r="3.500" fill="#5b8def"/>',
};
export const sticker = (name: keyof typeof STICKERS) => svg('hb-sticker', '48 48', STICKERS[name]);

const PROP_ART: Record<PropId, string> = {
  plant: '<path d="M30 60C28 40 10 38 8 22c16 0 22 12 22 26 0-18 6-32 22-36 0 20-16 26-20 48z" fill="#3e8b5c"/><path d="M14 58h32l-5 32H19z" fill="#d9774e"/>',
  lamp: '<path d="M16 8h28l12 34H4z" fill="#ffd21f"/><path d="M28 42h4v40h-4zM14 82h32v8H14z" fill="#17181c"/>',
  cup: '<path d="M42 58h8a7 7 0 010 18h-8" fill="none" stroke="#2447e6" stroke-width="5"/><path d="M8 50h36v32a8 8 0 01-8 8H16a8 8 0 01-8-8z" fill="#2447e6"/><path d="M18 42c-4-8 6-10 2-18M32 42c-4-8 6-10 2-18" fill="none" stroke="#8b939b" stroke-width="3" stroke-linecap="round"/>',
  cat: '<path d="M12 40l2-18 10 8h12l10-8 2 18c0 8-4 12-6 14 8 8 10 24 8 36H10c-2-12 0-28 8-36-2-2-6-6-6-14z" fill="#4a4f58"/><circle cx="23" cy="40" r="2.500" fill="#ffd21f"/><circle cx="37" cy="40" r="2.500" fill="#ffd21f"/><path d="M28 46h4l-2 3z" fill="#f6c9d4"/>',
};
export const propArt = (id: PropId) => svg('hb-prop', '60 90', PROP_ART[id]);
