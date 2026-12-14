// DAY2(12/30)同人摊位地图:把摊位号(如「西 と09b」)换算成官方 PDF 底图上的位置。移植自原网页。纯函数。
import { site } from './site';
import { fold } from './text';
import type { EventRecord } from './types';

export type CircleHall = 'west12' | 'south12' | 'east123' | 'east7';
export const CIRCLE_HALLS = Object.keys(site.circleNames) as CircleHall[];

export interface CircleSpot {
  hall: CircleHall;
  /** 区块假名 */
  area: string;
  /** 底图坐标系里的位置 */
  at: [number, number];
  /** true:定位到桌号;false:只知道区块 */
  exact: boolean;
}

/** 摊位号 -> 位置;东馆、没写区块或查不到的返回 null */
export function circleLocation(booth: string): CircleSpot | null {
  const b = booth.normalize('NFKC').replace(/\s+/g, '');
  const m = /(?:^|[^ぁ-んァ-ヶA-Za-z])([ぁ-んa-z])(\d{1,2})[ab]*$/.exec(b);
  if (!m) return null;
  if (site.circleWest[m[1]] && !/^南|^東|^东/.test(b)) {
    const exact = site.circleExact[m[1] + m[2].padStart(2, '0')];
    return { hall: 'west12', area: m[1], at: exact ?? site.circleWest[m[1]], exact: Boolean(exact) };
  }
  if (site.circleSouth[m[1]] && /^南/.test(b)) return { hall: 'south12', area: m[1], at: site.circleSouth[m[1]], exact: false };
  return null;
}

export interface CircleGroup {
  key: string;
  spot: CircleSpot;
  rows: EventRecord[];
}

/** 只收已核实、12/30 出摊、有摊位号的记录 */
export const isCircleDay2 = (e: EventRecord) => e.hall === 'circle' && e.state === 'confirmed' && !!e.booth && e.dates.includes('30');

/** 某个馆里匹配搜索词的摊位,同一位置的记录归到一起 */
export function circleGroups(events: EventRecord[], hall: CircleHall, query: string): CircleGroup[] {
  const q = fold(query);
  const groups = new Map<string, CircleGroup>();
  for (const e of events) {
    if (!isCircleDay2(e)) continue;
    const spot = circleLocation(e.booth);
    if (spot?.hall !== hall || (q && !fold(`${e.coser} ${e.booth} ${e.brand}`).includes(q))) continue;
    const key = spot.at.join(',');
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, spot, rows: [] }));
    g.rows.push(e);
  }
  return [...groups.values()];
}

/** 标记上的字:定位到桌号写桌号,否则写「と 区」 */
export const circleMarkLabel = (g: CircleGroup) => (g.spot.exact ? g.rows[0].booth.replace(/^西\s*1?\s*/, '') : g.spot.area);

/** 位置换算成底图上的比例(0~1) */
export function circleFraction(hall: CircleHall, at: [number, number]): { x: number; y: number } {
  const [, left, top, right, bottom] = site.circleMaps[hall];
  return { x: (at[0] - left) / (right - left), y: (at[1] - top) / (bottom - top) };
}

/** 底图宽高比 */
export function circleAspect(hall: CircleHall): number {
  const [, left, top, right, bottom] = site.circleMaps[hall];
  return (right - left) / (bottom - top);
}

/** 点名单定位时的放大倍数(相对全图):有桌号放大更多,只有区块放小一点 */
export const circleFocusZoom = (spot: CircleSpot) => (spot.exact ? 3 : 2);
