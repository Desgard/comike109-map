// 首页「摊位」列表:在摊位查询的数据(网格 + 各日名录 + 本站已核实记录)上筛选、排序、搜索。纯函数。
import type { CircleLink } from './cosers';
import { type Cell, type Circle, isCircleHall, searchSpaces, type Space, spacesOn } from './lookup';
import { isActiveState } from './model';
import { fold } from './text';
import type { Place } from './types';

export interface SpaceRow extends Space {
  /** 当天本站已核实、未取消的 Coser / 出展者名 */
  cosers: string[];
}

/** 区块顺序:东 A–Z、ア–ン,西 あ–ん,南 a–z */
const scriptRank = (block: string) => (/[A-Z]/.test(block) ? 0 : /[ァ-ヶ]/.test(block) ? 1 : /[ぁ-ゖ]/.test(block) ? 2 : 3);

/** 桌号自然升序(区块,再按号码) */
export function compareBooth(a: string, b: string): number {
  const rank = scriptRank(a[0] ?? '') - scriptRank(b[0] ?? '');
  if (rank) return rank;
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
  return (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0);
}

/** 某日有社团或已核实记录的桌位,已核实 Coser 的在前,同等按桌号 */
export function spaceRows(cells: Cell[], directory: Map<string, Circle[]>, places: Place[], links: ReadonlyMap<number, CircleLink>, day: string): SpaceRow[] {
  const rows: SpaceRow[] = [];
  for (const s of spacesOn(cells, directory, places, day)) {
    if (!s.circles.length && !s.places.length) continue;
    const cosers = [...new Set(s.places.flatMap((p) => p.entries.filter((e) => e.dates.includes(day) && isActiveState(e)).map((e) => e.coser)))];
    // X 账号也可搜(与原网页一致)
    const handles = s.circles.map((c) => links.get(c.id)?.[1] ?? '').filter(Boolean);
    rows.push({ ...s, cosers, search: handles.length ? s.search + ' ' + handles.map(fold).join(' ') : s.search });
  }
  return rows.sort((a, b) => Number(b.cosers.length > 0) - Number(a.cosers.length > 0) || compareBooth(a.booth, b.booth));
}

export type SpaceRegion = '' | 'east' | 'west' | 'south';
const prefix: Record<Exclude<SpaceRegion, ''>, string> = { east: 'e', west: 'w', south: 's' };
export const inRegion = (hall: string, region: SpaceRegion) => !region || (isCircleHall(hall) && hall[0] === prefix[region]);

export interface SpaceFilter {
  region: SpaceRegion;
  /** 馆 id,空为不限 */
  hall: string;
  verified: boolean;
  query: string;
}

export function filterSpaceRows(rows: SpaceRow[], f: SpaceFilter): SpaceRow[] {
  const scoped = !f.region && !f.hall && !f.verified ? rows : rows.filter((r) => inRegion(r.hall, f.region) && (!f.hall || r.hall === f.hall) && (!f.verified || r.cosers.length > 0));
  const q = f.query.trim().replace(/^@/, '');
  return q ? (searchSpaces(scoped, q) as SpaceRow[]) : scoped;
}
