// 책장 규칙: 카테고리, 순서, 책 놓을 자리 계산. 화면을 모른다
import type { Book } from './types';

export interface Category { id: string; name: string; color: string }
export const CATEGORY_COLORS = ['#5b8def', '#ff8a5c', '#4fb286', '#e9b93a', '#c58be0', '#8a949e'] as const;
export const SORTS = [
  { id: 'read', name: '최근 읽은 순', note: '읽던 책이 저절로 앞으로 와요' },
  { id: 'add', name: '최근 넣은 순', note: '새로 넣은 책이 앞으로 와요' },
  { id: 'name', name: '제목 순', note: '가나다 순서예요' },
  { id: 'my', name: '고정 위치', note: '내가 놓은 자리에서 움직이지 않아요' },
] as const;
export const WALLS = ['민무늬', '줄무늬', '물방울', '타일'] as const;
export const PROPS = [{ id: 'plant', name: '화분' }, { id: 'lamp', name: '스탠드' }, { id: 'cup', name: '머그잔' }, { id: 'cat', name: '고양이' }] as const;
export type PropId = (typeof PROPS)[number]['id'];
/** 순서 목록에서 소품 자리를 가리키는 말. 책 번호와 겹치지 않는다 */
export const PROP_SPOT = 'props';

export interface Shelf {
  /** shelf: 꾸미는 책장, cat: 카테고리별 */
  view: 'shelf' | 'cat';
  sort: (typeof SORTS)[number]['id'];
  /** 두 손가락으로 줄인 책장 */
  small: boolean;
  wall: number;
  props: PropId[];
  cats: Category[];
  /** 고정 위치일 때 책과 소품의 순서 */
  order: string[];
}
export const NEW_SHELF: Shelf = { view: 'shelf', sort: 'read', small: false, wall: 1, props: ['plant', 'cat'], cats: [], order: [] };

/** 저장된 값이 깨졌거나 옛 모양이어도 책장은 열린다 */
export function parseShelf(json: string | null): Shelf {
  let v: Partial<Record<keyof Shelf, unknown>> = {};
  try { const x: unknown = JSON.parse(json ?? '{}'); if (typeof x === 'object' && x) v = x; } catch { /* 처음 모양으로 */ }
  const list = (x: unknown): unknown[] | null => (Array.isArray(x) ? x : null);
  return {
    view: v.view === 'cat' ? 'cat' : 'shelf',
    sort: SORTS.find((s) => s.id === v.sort)?.id ?? 'read',
    small: v.small === true,
    wall: WALLS[v.wall as number] ? (v.wall as number) : NEW_SHELF.wall,
    props: list(v.props)?.flatMap((p) => PROPS.find((x) => x.id === p)?.id ?? []).slice(0, 2) ?? NEW_SHELF.props,
    cats: (list(v.cats) ?? []).filter((c): c is Category => {
      const x = c as Partial<Category> | null;
      return typeof x?.id === 'string' && typeof x.name === 'string' && /^#[0-9a-f]{6}$/i.test(x.color ?? '');
    }),
    order: (list(v.order) ?? []).filter((x): x is string => typeof x === 'string'),
  };
}

/** 책장에 놓을 순서 (책 번호와 소품 자리). books는 최근 읽은 순으로 들어온다 */
export function arrange(books: Book[], shelf: Pick<Shelf, 'sort' | 'order' | 'props'>): string[] {
  const has = shelf.props.length > 0;
  if (shelf.sort === 'my') {
    const ids = new Set(books.map((b) => b.id)), kept = shelf.order.filter((id, i, all) => (ids.has(id) || (id === PROP_SPOT && has)) && all.indexOf(id) === i);
    const fresh = books.map((b) => b.id).filter((id) => !kept.includes(id)); // 새로 넣은 책은 맨 앞에
    const all = [...fresh, ...kept];
    if (has && !all.includes(PROP_SPOT)) all.splice(1, 0, PROP_SPOT);
    return all;
  }
  const list = [...books];
  if (shelf.sort === 'add') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (shelf.sort === 'name') list.sort((a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true }));
  const out = [...list.filter((b) => b.pin), ...list.filter((b) => !b.pin)].map((b) => b.id);
  if (has) out.splice(1, 0, PROP_SPOT);
  return out;
}

export interface Spot { x: number; y: number; w: number; h: number; spine: boolean }
export interface Layout {
  spots: Map<string, Spot>;
  /** 선반 윗면의 높이 */
  boards: number[];
  labels: { key: string; y: number; count: number }[];
  height: number;
}

/** 한 줄에 놓을 표지 수. 모두 표지로 놓을 수 없으면 나머지는 옆면으로 세운다. n은 한 줄에 들어가는 만큼이어야 한다 */
export const coversIn = (n: number, room: number, cover: number, spine: number, gap: number) =>
  n * cover + (n - 1) * gap <= room ? n : Math.max(1, Math.floor((room - n * (spine + gap) + gap) / (cover - spine)));

const BOARD = 10;

/** 꾸미는 책장. 폰은 한 줄에 두 권, 줄이면 다섯 권 */
export function placeShelf(items: string[], width: number, small: boolean): Layout {
  const wide = width >= 700, side = small ? 12 : wide ? 24 : 17, gap = small ? 8 : wide ? 20 : 14;
  const fit = (cell: number) => Math.floor((width - 2 * side + gap) / (cell + gap));
  const n = small ? Math.max(5, fit(96)) : Math.max(2, fit(170));
  const w = (width - 2 * side - gap * (n - 1)) / n, h = w * 1.4, step = h + BOARD + (small ? 12 : 42);
  const rows = Math.ceil(items.length / n);
  return {
    spots: new Map(items.map((id, i) => [id, { x: side + (i % n) * (w + gap), y: 6 + Math.floor(i / n) * step, w, h, spine: false }])),
    boards: Array.from({ length: rows }, (_, r) => 6 + r * step + h),
    labels: [], height: 6 + rows * step,
  };
}

/** 카테고리별 책장. 자리가 되는 만큼 표지를, 나머지는 옆면을 보여 준다 */
export function placeGroups(groups: { key: string; ids: string[] }[], width: number, small: boolean): Layout {
  const k = width >= 700 ? 1.3 : 1, cover = (small ? 55 : 100) * k, spine = (small ? 20 : 34) * k, h = cover * 1.4, gap = 4, side = small ? 12 : 16, room = width - 2 * side;
  const most = Math.floor((room - cover) / (spine + gap)) + 1;
  const out: Layout = { spots: new Map(), boards: [], labels: [], height: 0 };
  let y = 6;
  for (const { key, ids } of groups) {
    out.labels.push({ key, y, count: ids.length });
    y += 30;
    if (!ids.length) { y += h / 2; out.boards.push(y); y += BOARD + 14; }
    for (let from = 0; from < ids.length; from += most) {
      const row = ids.slice(from, from + most), covers = coversIn(row.length, room, cover, spine, gap);
      let x = side;
      row.forEach((id, i) => {
        const spined = i >= covers, tall = spined ? h * [0.94, 0.86, 1, 0.9][i % 4]! : h, w = spined ? spine : cover;
        out.spots.set(id, { x, y: y + h - tall, w, h: tall, spine: spined });
        x += w + gap;
      });
      y += h;
      out.boards.push(y);
      y += BOARD + 14;
    }
  }
  out.height = y;
  return out;
}
