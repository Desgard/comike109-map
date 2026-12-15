// 收藏路线:入场口、按馆分层的最近邻排序、逐站指引。移植自原网页 lookup,纯函数。
// 通道、栅格寻路没有移植:路线只在同一馆内连直线示意,换馆换层给文字指引。
import type { HallId } from './lookup';

export type Sheet = 'east' | 'ws' | 'corp';
export const sheetOf = (hall: string): Sheet => (['e1', 'e2', 'e3', 'e7', 'e8'].includes(hall) ? 'east' : ['w1', 'w2', 's1', 's2'].includes(hall) ? 'ws' : 'corp');

/** 各馆在全馆联图里的原点(与原网页一致),只用来估算跨馆远近 */
const ORIGIN: Record<string, [number, number]> = {
  w: [3020, 0], s: [3733, -1090],
  e3: [0, 0], e2: [396, 0], e1: [856, 0], e7: [-550, 483], e8: [-402, 210],
  w1: [1590, 0], w2: [2144, 0], s2: [2139, -908], s1: [2129, -519],
};
/** 馆内坐标 -> 全馆联图坐标;东 7 的单馆图是旋转 180° 的 */
export const world = (hall: string, u: number, v: number): [number, number] => {
  const [a, b] = ORIGIN[hall] ?? [0, 0];
  return hall === 'e7' ? [a + 505 - u, b + 626 - v] : [a + u, b + v];
};

export interface Gate {
  code: string;
  hall: HallId | 'e8';
  x: number;
  y: number;
  /** 手册双向出入口(其余是本图自编的馆内通道参考点) */
  official: boolean;
  /** 位置说明,保持原文(日文/中文混写的现场用语) */
  label: string;
}

const DOORS: [Gate['hall'], number, number, string][] = [
  ['w', 65, 197, '西侧上段'], ['w', 65, 474, '西3 · 外侧'], ['w', 65, 751, '西3 · 外侧'],
  ['w', 400, 753, '西3 · 屋顶侧'], ['w', 400, 477, '西3 · 屋顶侧'],
  ['w', 531, 350, '西4 · 屋顶侧'], ['w', 822, 350, '西4 · 屋顶侧'],
  ['w', 235, 36, '西馆外侧'], ['w', 528, 36, '西4 · 外侧'], ['w', 821, 36, '西4 · 南馆方向'],
  ['s', 335, 912, '南3 · 西馆方向'], ['s', 73, 750, '南3 · 外侧'], ['s', 73, 656, '南3 · 外侧'],
  ['s', 487, 759, '南3 · 走廊侧'], ['s', 487, 310, '南4 · 走廊侧'], ['s', 73, 301, '南4 · 外侧'], ['s', 73, 208, '南4 · 外侧'],
  ['e3', 195, 414, '东3 · Galleria'], ['e2', 227, 414, '东2 · Galleria'], ['e1', 197, 414, '东1 · Galleria'],
  ['e7', 205, 622, '东7 · 连接区'], ['e8', 193, 205, '东8 · 连接区'],
  ['w1', 256, 402, '西1 · 中庭'], ['w2', 171, 401, '西2 · 中庭'],
  ['s1', 268, 416, '南1 · 西馆方向'], ['s2', 392, 208, '南2 · 走廊侧'],
  ['w1', 492, 790, '西馆中庭 · 入口大厅方向'], ['e3', 12, 447, '东区 · 连接通道'],
  ['e1', 366, 450, '东区 · 西馆方向'], ['w2', 258, 12, '西2 · 南馆方向'],
];
export const GATES: Gate[] = DOORS.map(([hall, x, y, label], i) => ({
  code: (i < 10 ? 'W' : i < 17 ? 'S' : 'G') + String(i < 10 ? i + 1 : i < 17 ? i - 9 : i - 16).padStart(2, '0'),
  hall,
  x,
  y,
  official: i < 17,
  label,
}));
export const gateBy = (code: string) => GATES.find((g) => g.code === code);

/** 入场方式:排队/受理地点(areaKey 对应入场示意)。文字在 i18n.ts 的 admission 里 */
export type Ticket = 'amWest' | 'amEast' | 'pm' | 'earlyWest' | 'earlyEast' | 'lateEast' | 'tft';
export const TICKETS: Ticket[] = ['amWest', 'amEast', 'pm', 'earlyWest', 'earlyEast', 'lateEast', 'tft'];
export const ticketArea: Record<Ticket, 'park' | 'east' | 'west' | 'tft'> = { amWest: 'park', amEast: 'east', pm: 'park', earlyWest: 'west', earlyEast: 'east', lateEast: 'west', tft: 'tft' };

export interface Stop {
  id: string;
  kind: 'space' | 'corp' | 'gate';
  when: string;
  hall: string;
  x: number;
  y: number;
  /** 桌位码 / 企业展位号 / 门编号(前缀 @) */
  booth: string;
  name: string;
  gate?: Gate;
  /** 第几站(不含入场起点) */
  order?: number;
}

export type Tickets = Record<string, Ticket>;
export const defaultTickets: Tickets = { '29': 'amWest', '30': 'amWest', '31': 'amWest' };

export function entryFor(when: string, remaining: Stop[], tickets: Tickets, manual: Record<string, Gate | undefined>): Stop {
  let g = manual[when];
  if (!g) {
    const ticket = tickets[when];
    const ws = remaining.some((p) => sheetOf(p.hall) === 'ws');
    const upper = remaining.some((p) => sheetOf(p.hall) === 'corp');
    const code = ticketArea[ticket] === 'east' ? 'G11' : ticket === 'earlyWest' || (upper && !ws) ? 'W05' : 'G10';
    g = gateBy(code)!;
  }
  return { id: `entry/${when}`, kind: 'gate', when, hall: g.hall, x: g.x, y: g.y, booth: `@${g.code}`, name: g.label, gate: g };
}

/** 一天里的路线:入场口开头,每次取「同馆 → 同层 → 其他层」里最近的下一站 */
export function planRoute(candidates: Stop[], tickets: Tickets, manual: Record<string, Gate | undefined>): Stop[] {
  const byDay = new Map<string, Stop[]>();
  for (const p of candidates) byDay.set(p.when, [...(byDay.get(p.when) ?? []), p]);
  const result: Stop[] = [];
  for (const when of [...byDay.keys()].sort()) {
    const remaining = [...byDay.get(when)!];
    const entrance = entryFor(when, remaining, tickets, manual);
    result.push(entrance);
    let [hall, a, b] = [entrance.hall, ...world(entrance.hall, entrance.x, entrance.y)] as [string, number, number];
    let first = true;
    while (remaining.length) {
      let best = Infinity;
      let index = 0;
      remaining.forEach((p, i) => {
        const [u, v] = world(p.hall, p.x, p.y);
        const cost =
          p.hall === hall || (first && sheetOf(p.hall) === sheetOf(hall))
            ? Math.hypot(u - a, v - b)
            : sheetOf(p.hall) === sheetOf(hall)
              ? 10000 + Math.hypot(u - a, v - b)
              : 30000 + (sheetOf(p.hall) === 'ws' ? 0 : 10000) + Math.hypot(u, v);
        if (cost < best) {
          best = cost;
          index = i;
        }
      });
      const [p] = remaining.splice(index, 1);
      result.push(p);
      [hall, a, b] = [p.hall, ...world(p.hall, p.x, p.y)] as [string, number, number];
      first = false;
    }
  }
  let order = 0;
  for (const s of result) if (s.kind !== 'gate') s.order = ++order;
  return result;
}

/** 换层/换区时接续的门:去东区走 G12,去企业区走 W05,去西南区走 G10 */
export function arrivalLink(p: Stop | undefined, q: Stop | undefined): { gate: Gate; viaEast: boolean } | null {
  if (!p || !q || p.when !== q.when || sheetOf(p.hall) === sheetOf(q.hall)) return null;
  const h = q.hall;
  const gate = gateBy(h.startsWith('e') ? 'G12' : h.length === 1 ? 'W05' : 'G10')!;
  return { gate, viaEast: p.hall.startsWith('e') || h.startsWith('e') };
}

export type Direction =
  | { kind: 'start'; link: ReturnType<typeof arrivalLink>; next: Stop }
  | { kind: 'end' }
  | { kind: 'nextDay'; day: string; next: Stop }
  | { kind: 'sameHall'; next: Stop }
  | { kind: 'hall'; from: string; to: string; corridor: 'upper' | 'west' | 'cross'; next: Stop }
  | { kind: 'sheet'; from: string; to: string; viaEast: boolean; level: boolean; gate: Gate; next: Stop };

export function direction(p: Stop, q: Stop | undefined): Direction {
  if (!q) return { kind: 'end' };
  if (p.kind === 'gate' && q.when === p.when) return { kind: 'start', link: arrivalLink(p, q), next: q };
  if (p.when !== q.when) return { kind: 'nextDay', day: q.when, next: q };
  const a = p.hall;
  const b = q.hall;
  if (sheetOf(a) !== sheetOf(b)) {
    const link = arrivalLink(p, q)!;
    return { kind: 'sheet', from: a, to: b, viaEast: link.viaEast, level: [a, b].some((h) => h === 'w' || h === 's'), gate: link.gate, next: q };
  }
  if (a !== b) return { kind: 'hall', from: a, to: b, corridor: a.length === 1 ? 'upper' : a[0] !== b[0] ? 'west' : 'cross', next: q };
  return { kind: 'sameHall', next: q };
}

/** 当前馆里要画的路线段:相邻两站都在这个馆(含入场口),连直线 */
export function legsIn(stops: Stop[], hall: string, day: string): [Stop, Stop][] {
  const out: [Stop, Stop][] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const p = stops[i];
    const q = stops[i + 1];
    if (p.when === day && q.when === day && p.hall === hall && q.hall === hall) out.push([p, q]);
  }
  return out;
}
