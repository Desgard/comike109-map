// 收藏 -> 某一天的逛展路线站点。排序与入场口用 lib/route,通道路径用 lib/aisle。纯函数,tests/tour.test.ts 覆盖。
import { type Cell, type Circle, openOn, parseSpaceId, spaceId } from './lookup';
import { activeOn } from './model';
import { placeTarget } from './nav';
import { type Gate, planRoute, type Stop, type Tickets } from './route';
import { site } from './site';
import type { Place } from './types';

export interface TourSource {
  ids: ReadonlySet<string>;
  day: string;
  cells: Cell[];
  directory: Map<string, Circle[]>;
  places: readonly Place[];
  placeName: (p: Place) => string;
}

export interface TourCandidates {
  /** 当天能落到图上的收藏,每张桌 / 每个展台一条 */
  stops: Stop[];
  /** 当天的收藏里没有坐标、排不进路线的(摄影区、只知道区块等) */
  unplaced: string[];
}

export function tourCandidates(src: TourSource): TourCandidates {
  const by = new Map<string, Stop>();
  const unplaced: string[] = [];
  const cellBy = new Map(src.cells.map((c) => [c.booth, c]));
  const addSpace = (booth: string, name: string) => {
    const c = cellBy.get(booth);
    if (!c || !openOn(c.block, src.day)) return false;
    const old = by.get(booth);
    const brand = [...new Set((src.directory.get(booth) ?? []).map((r) => r.brand))].join(' / ') || name;
    if (!old) by.set(booth, { id: spaceId(src.day, booth), kind: 'space', when: src.day, hall: c.hall, x: c.x, y: c.y, booth, name: brand });
    return true;
  };
  for (const id of src.ids) {
    const s = parseSpaceId(id);
    if (s?.day === src.day) addSpace(s.booth, '');
  }
  for (const p of src.places) {
    if (!src.ids.has(p.id)) continue;
    if (p.kind === 'corp') {
      const pos = site.officialPositions[p.booth];
      if (pos) by.set(p.booth, { id: p.id, kind: 'corp', when: src.day, hall: pos[0], x: pos[1], y: pos[2], booth: p.booth, name: src.placeName(p) });
      else unplaced.push(src.placeName(p));
      continue;
    }
    if (!p.entries.some((e) => activeOn(e, src.day))) continue;
    if (p.kind === 'circle') {
      const target = placeTarget(p, src.cells, src.placeName(p));
      if (target.precision === 'exact' && addSpace(target.code, src.placeName(p))) continue;
    }
    unplaced.push(src.placeName(p));
  }
  return { stops: [...by.values()], unplaced };
}

/** 一天的完整路线:入场口 + 按馆排好的各站 */
export function planTour(candidates: Stop[], tickets: Tickets, manual: Record<string, Gate | undefined>): Stop[] {
  // 先按桌号排一遍,结果不随收藏的先后顺序变化
  return planRoute([...candidates].sort((a, b) => (a.booth < b.booth ? -1 : 1)), tickets, manual);
}
