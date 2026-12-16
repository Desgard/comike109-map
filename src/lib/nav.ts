// 「当前位置」导航的纯逻辑:方位角、距离、指南针换算与平滑、跨馆路径、号码与目的地解析。tests/nav.test.ts 覆盖。
import { CALIBRATION, DECLINATION, type HallLink, type LinkEnd, type LinkKind, LINKS } from '../data/navCalibration';
import { ALL_HALLS, type Cell, circleCode, type Circle, type HallId, openOn, parseQuery } from './lookup';
import { gateBy } from './route';
import { site } from './site';
import { fold } from './text';
import type { Place } from './types';

// ---- 角度 ----

export const norm360 = (deg: number) => ((deg % 360) + 360) % 360;
/** 从 from 转到 to 的最短角度,(-180, 180] */
export const angleDiff = (from: number, to: number) => {
  const d = norm360(to - from);
  return d > 180 ? d - 360 : d;
};

/** 箭头角度:目标方位 − 设备朝向,0 表示正前方,顺时针 */
export const arrowAngle = (bearing: number, heading: number) => norm360(bearing - heading);

/**
 * 角度平滑:沿最短方向走一部分,跨 0/360 不会绕一整圈。
 * 返回值是「连续角」(可以小于 0 或大于 360),直接拿去做 rotate 也不会跳变。
 */
export const smoothAngle = (prev: number | null, next: number, alpha: number) => (prev === null ? next : prev + angleDiff(prev, next) * alpha);

type Vec = { x: number; y: number; z: number };
const cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (a: Vec): Vec | null => {
  const n = Math.sqrt(dot(a, a));
  return n > 1e-6 ? { x: a.x / n, y: a.y / n, z: a.z / n } : null;
};

/**
 * 倾斜补偿后的磁北朝向(度)。up 是设备坐标系里指向天顶的向量,field 是磁场向量。
 * 「前方」取 机顶(+y) 与 背面(−z) 之和:平端着时是机顶方向,竖着举时是背后摄像头方向。
 * 数据退化(自由落体、磁场与重力平行、前方恰好竖直)时返回 null。
 */
export function magneticHeading(up: Vec, field: Vec): number | null {
  const u = unit(up);
  if (!u) return null;
  const east = unit(cross(field, u));
  if (!east) return null;
  const north = cross(u, east);
  const forward = { x: 0, y: 1, z: -1 };
  const e = dot(forward, east);
  const n = dot(forward, north);
  if (Math.hypot(e, n) < 0.15) return null;
  return norm360((Math.atan2(e, n) * 180) / Math.PI);
}

/** 加速度计读数 → 天顶向量。iOS 静止时读到的是重力方向(朝下),Android 读到的是支撑力(朝上)。 */
export const upFromAccelerometer = (a: Vec, os: string): Vec => (os === 'ios' ? { x: -a.x, y: -a.y, z: -a.z } : a);

export const trueHeading = (magnetic: number) => norm360(magnetic + DECLINATION);

export type Turn = 'ahead' | 'right' | 'behind' | 'left';
export function turnOf(relative: number): Turn {
  const d = norm360(relative);
  return d <= 30 || d >= 330 ? 'ahead' : d < 150 ? 'right' : d <= 210 ? 'behind' : 'left';
}

export const COMPASS8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Compass8 = (typeof COMPASS8)[number];
export const compass8 = (bearing: number): Compass8 => COMPASS8[Math.round(norm360(bearing) / 45) % 8];

// ---- 方位与距离 ----

export interface Point {
  hall: HallId;
  x: number;
  y: number;
}
type XY = { x: number; y: number };

/** 同一馆内从 a 看 b 的真北方位角;两点重合返回 null */
export function bearingBetween(hall: HallId, a: XY, b: XY): number | null {
  const c = CALIBRATION[hall];
  const right = (b.x - a.x) * c.sx;
  const up = (a.y - b.y) * c.sy;
  if (!right && !up) return null;
  return norm360(c.up + (Math.atan2(right, up) * 180) / Math.PI);
}

export function distanceBetween(hall: HallId, a: XY, b: XY): number {
  const c = CALIBRATION[hall];
  return Math.hypot((b.x - a.x) * c.sx, (b.y - a.y) * c.sy);
}

export type DistanceLabel = { kind: 'near'; m: number } | { kind: 'about'; m: number } | { kind: 'range'; from: number; to: number };

/**
 * 显示用的距离。比例中等置信:100 m 内取整到 5 m、以上到 10 m;
 * 比例低置信:只给 ±35% 的区间(取整到 10 m),不假装精确。
 */
export function distanceLabel(hall: HallId, meters: number): DistanceLabel {
  if (meters < 10) return { kind: 'near', m: 10 };
  if (CALIBRATION[hall].scale === 'low') {
    const from = Math.floor((meters * 0.65) / 10) * 10;
    return from < 10 ? { kind: 'near', m: Math.ceil((meters * 1.35) / 10) * 10 } : { kind: 'range', from, to: Math.ceil((meters * 1.35) / 10) * 10 };
  }
  const step = meters < 100 ? 5 : 10;
  return { kind: 'about', m: Math.round(meters / step) * step };
}

/** 地图坐标 → 北朝上的米制平面(x 向东,y 向南),画「北朝上」的小地图用 */
export function toNorthUp(hall: HallId, p: XY): XY {
  const c = CALIBRATION[hall];
  const x = p.x * c.sx;
  const y = p.y * c.sy;
  const r = (c.up * Math.PI) / 180;
  return { x: x * Math.cos(r) - y * Math.sin(r), y: x * Math.sin(r) + y * Math.cos(r) };
}

/** 与 toNorthUp 相同的变换,写成 SVG matrix() */
export function northUpMatrix(hall: HallId): string {
  const c = CALIBRATION[hall];
  const r = (c.up * Math.PI) / 180;
  return `matrix(${c.sx * Math.cos(r)} ${c.sx * Math.sin(r)} ${-c.sy * Math.sin(r)} ${c.sy * Math.cos(r)} 0 0)`;
}

// ---- 跨馆路径 ----

export interface Hop {
  kind: LinkKind;
  from: HallId;
  to: HallId;
  /** 当前馆里要走到的出口 */
  exit: XY;
  exitGate: string | null;
  /** 切换场馆后,在下一馆里的起点 */
  entry: XY;
}

const endPoint = (e: LinkEnd): XY => {
  if (e.gate) {
    const g = gateBy(e.gate)!;
    return { x: g.x, y: g.y };
  }
  return { x: e.at![0], y: e.at![1] };
};

const hopOf = (link: HallLink, forward: boolean): Hop => {
  const [a, b] = forward ? [link.a, link.b] : [link.b, link.a];
  return { kind: link.kind, from: a.hall, to: b.hall, exit: endPoint(a), exitGate: a.gate, entry: endPoint(b) };
};

/**
 * 从 origin 所在馆到目标馆的最省路径(Dijkstra),可能多跳;同馆返回 [],不连通返回 null。
 * 代价 = 连通表的固定代价 + 馆内走到出口的距离(每 60 m 记 1),所以「合适的出口」会随所在位置变化。
 */
export function planHops(origin: Point, target: HallId, links: HallLink[] = LINKS): Hop[] | null {
  if (origin.hall === target) return [];
  interface State { cost: number; at: Point; path: Hop[] }
  const open: State[] = [{ cost: 0, at: origin, path: [] }];
  const done = new Set<HallId>();
  while (open.length) {
    open.sort((p, q) => p.cost - q.cost || p.path.length - q.path.length);
    const cur = open.shift()!;
    if (cur.at.hall === target) return cur.path;
    if (done.has(cur.at.hall)) continue;
    done.add(cur.at.hall);
    for (const link of links) {
      for (const forward of [true, false]) {
        const hop = hopOf(link, forward);
        if (hop.from !== cur.at.hall || done.has(hop.to)) continue;
        open.push({ cost: cur.cost + link.cost + distanceBetween(hop.from, cur.at, hop.exit) / 60, at: { hall: hop.to, ...hop.entry }, path: [...cur.path, hop] });
      }
    }
  }
  return null;
}

/** 这一跳是上楼、下楼还是平层(企业区 w / s 在 4F,其余在 1F) */
export function levelChange(hop: Pick<Hop, 'from' | 'to'>): 'up' | 'down' | 'same' {
  const upper = (h: HallId) => h === 'w' || h === 's';
  return upper(hop.from) === upper(hop.to) ? 'same' : upper(hop.to) ? 'up' : 'down';
}

// ---- 位置与目的地解析 ----

export interface Target {
  /** 稳定键:cell/ア01、corp/1161、block/e1/ア、place/<id> */
  key: string;
  /** 号码或区块,如 ア01、1161、ア */
  code: string;
  /** 社团 / 展台 / Coser 名,可为空 */
  name: string;
  /** null:没有坐标,无法导航 */
  point: Point | null;
  precision: 'exact' | 'block' | 'none';
}

const cellTarget = (c: Cell, name = ''): Target => ({ key: `cell/${c.booth}`, code: c.booth, name, point: { hall: c.hall as HallId, x: c.x, y: c.y }, precision: 'exact' });

/** 一张同人桌位 → 目的地,名字用当天名录里的社团名;桌号不存在返回 null */
export function spaceTarget(booth: string, cells: Cell[], directory: Map<string, Circle[]>): Target | null {
  const cell = cells.find((c) => c.booth === booth);
  return cell ? cellTarget(cell, [...new Set((directory.get(booth) ?? []).map((r) => r.brand))].join(' / ')) : null;
}

/** 区块在各馆里的代表点:该区块在这个馆里所有桌位中,离几何中心最近的那张桌 */
export function blockTargets(cells: Cell[], block: string): Target[] {
  const by = new Map<string, Cell[]>();
  for (const c of cells) if (c.block === block) by.set(c.hall, [...(by.get(c.hall) ?? []), c]);
  return [...by].map(([hall, list]) => {
    const cx = list.reduce((n, c) => n + c.x, 0) / list.length;
    const cy = list.reduce((n, c) => n + c.y, 0) / list.length;
    const mid = list.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? b : a));
    return { key: `block/${hall}/${block}`, code: block, name: '', point: { hall: hall as HallId, x: mid.x, y: mid.y }, precision: 'block' as const };
  });
}

function corpTarget(num: string, name: string): Target | null {
  const p = site.officialPositions[num];
  return p ? { key: `corp/${num}`, code: num, name, point: { hall: p[0], x: p[1], y: p[2] }, precision: 'exact' } : null;
}

const hallOfText = (text: string): HallId[] | null => {
  const m = /(東|东|西|南)\s*([1-8])?/.exec(text);
  if (!m) return null;
  if (m[1] === '東' || m[1] === '东') return m[2] ? [`e${m[2]}` as HallId] : ['e1', 'e2', 'e3', 'e7'];
  if (m[1] === '西') return m[2] === '1' || m[2] === '2' ? [`w${m[2]}` as HallId] : ['w1', 'w2'];
  return m[2] === '1' || m[2] === '2' ? [`s${m[2]}` as HallId] : ['s1', 's2'];
};

/** 一条展台记录 → 目的地。有桌号/展台号导到点,只认得出区块导到区块,否则 precision=none。 */
export function placeTarget(place: Place, cells: Cell[], name: string): Target {
  if (place.kind === 'corp') {
    const t = corpTarget(place.booth, name);
    if (t) return t;
  }
  if (place.kind === 'circle') {
    const code = circleCode(place.booth);
    const cell = code ? cells.find((c) => c.booth === code) : undefined;
    if (cell) return cellTarget(cell, name);
    // 只写了区块:「西1 め」「南 s ブロック」;区块字母前面只能是馆名、数字或空白
    const m = /(?:^|[東东西南\d\s馆館])([A-Za-zぁ-んァ-ン])\s*(?:区|ブロック)?\s*$/.exec(place.booth.normalize('NFKC').trim());
    if (m) {
      const halls = hallOfText(place.booth.normalize('NFKC'));
      const hit = blockTargets(cells, m[1]).filter((t) => !halls || halls.includes(t.point!.hall));
      if (hit.length === 1) return { ...hit[0], name };
    }
  }
  return { key: `place/${place.id}`, code: place.booth, name, point: null, precision: 'none' };
}

export interface SearchSource {
  cells: Cell[];
  /** 所选日期的社团名录 */
  directory: Map<string, Circle[]>;
  day: string;
  places: Place[];
  placeName: (p: Place) => string;
}

/**
 * 号码 / 名称联想。号码:同人桌号(可带馆名与 a/b,如 東V04a)、单个区块字(ア)、企业展台号(1161,可只输前几位)。
 * 名称:社团名、笔名、展台名、Coser 名。prefer 馆的结果排前面。
 */
export function searchTargets(raw: string, src: SearchSource, prefer: HallId | null, limit = 30): Target[] {
  const text = raw.normalize('NFKC').trim();
  if (!text) return [];
  const q = parseQuery(text);
  const found = new Map<string, { t: Target; rank: number }>();
  const add = (t: Target, rank: number) => {
    const old = found.get(t.key);
    if (!old || old.rank < rank) found.set(t.key, { t, rank });
  };
  const brandOf = (booth: string) => [...new Set((src.directory.get(booth) ?? []).map((r) => r.brand))].join(' / ');
  const cells = src.cells.filter((c) => openOn(c.block, src.day));

  if (q.code) {
    for (const c of cells) if (c.booth === q.code) add(cellTarget(c, brandOf(c.booth)), 100);
    // 只输了一位数字时,ア1 既可能是 ア01 也可能是 ア10–19
    const partial = /^(.)0(\d)$/.exec(q.code);
    if (partial && !/0\d(?:ab|[ab])?$/.test(text.replace(/\s/g, ''))) for (const c of cells) if (c.booth.startsWith(partial[1] + partial[2])) add(cellTarget(c, brandOf(c.booth)), 80);
  }
  if (q.block) for (const t of blockTargets(cells, q.block)) add(t, 95);

  const digits = /^(?:(?:西|南)\s*[34]?\s*)?#?(\d{2,4})$/.exec(text)?.[1];
  const corps = src.places.filter((p) => p.kind === 'corp' && site.officialPositions[p.booth]);
  if (digits) {
    const byNum = new Map(corps.map((p) => [p.booth, src.placeName(p)]));
    for (const num of Object.keys(site.officialPositions)) {
      if (num.startsWith(digits)) add(corpTarget(num, byNum.get(num) ?? '')!, num === digits ? 100 : 70);
    }
  }

  const term = fold(text);
  if (term && !digits && !q.block) {
    const score = (values: string[]) => {
      let best = 0;
      for (const v of values) {
        const f = fold(v);
        if (!f) continue;
        best = Math.max(best, f === term ? 90 : f.startsWith(term) ? 60 : f.includes(term) ? 40 : 0);
      }
      return best;
    };
    for (const p of src.places) {
      if (p.kind !== 'corp' && p.kind !== 'circle') {
        const s = score([p.name, p.original]);
        if (s) add(placeTarget(p, src.cells, src.placeName(p)), s - 10);
        continue;
      }
      const names = [src.placeName(p), p.name, p.original, ...(site.boothSearch[p.booth] ?? []).flatMap((v) => v.split('|'))];
      let s = score(names);
      let who = src.placeName(p);
      for (const e of p.entries) {
        if (e.state === 'cancelled') continue;
        const c = score([e.coser]);
        if (c > s) {
          s = c;
          who = `${e.coser} · ${src.placeName(p)}`;
        }
      }
      if (s) add(placeTarget(p, src.cells, who), s);
    }
    for (const c of cells) {
      const circles = src.directory.get(c.booth);
      if (!circles) continue;
      const s = score(circles.flatMap((r) => [r.brand, r.author]));
      if (s) add(cellTarget(c, brandOf(c.booth)), s);
    }
  }

  const order = (h: HallId | undefined) => (h === prefer ? -1 : h ? ALL_HALLS.indexOf(h) : 99);
  return [...found.values()]
    .sort((a, b) => b.rank - a.rank || order(a.t.point?.hall) - order(b.t.point?.hall) || a.t.code.localeCompare(b.t.code))
    .slice(0, limit)
    .map((r) => r.t);
}

// ---- 流程状态 ----

export interface NavState {
  hall: HallId | null;
  me: Point | null;
  dest: Target | null;
  /** 刚按了「我到了」的目的地 */
  arrived: Target | null;
}

export const initialNav: NavState = { hall: null, me: null, dest: null, arrived: null };

export type NavAction =
  | { type: 'hall'; hall: HallId }
  | { type: 'chooseHall' }
  | { type: 'locate'; point: Point }
  | { type: 'relocate' }
  | { type: 'dest'; target: Target }
  | { type: 'clearDest' }
  | { type: 'switchHall'; hop: Hop }
  | { type: 'arrive' };

export function navReduce(s: NavState, a: NavAction): NavState {
  switch (a.type) {
    case 'hall':
      return { ...s, hall: a.hall, me: s.me?.hall === a.hall ? s.me : null, arrived: null };
    case 'chooseHall':
      return { ...s, hall: null, me: null, arrived: null };
    case 'locate':
      return { ...s, hall: a.point.hall, me: a.point, arrived: null };
    case 'relocate':
      return { ...s, me: null, arrived: null };
    case 'dest':
      return { ...s, dest: a.target, arrived: null };
    case 'clearDest':
      return { ...s, dest: null, arrived: null };
    case 'switchHall':
      return { ...s, hall: a.hop.to, me: { hall: a.hop.to, ...a.hop.entry }, arrived: null };
    case 'arrive':
      return s.dest?.point ? { hall: s.dest.point.hall, me: s.dest.point, dest: null, arrived: s.dest } : s;
  }
}

export type Phase = 'hall' | 'locate' | 'idle' | 'unreachable' | 'arrived' | 'navigate';

export function phaseOf(s: NavState): Phase {
  // 没有坐标的目的地先说清楚,不让人白选一遍场馆和位置
  if (s.dest && !s.dest.point) return 'unreachable';
  if (!s.hall) return 'hall';
  if (!s.me) return 'locate';
  if (s.arrived) return 'arrived';
  return s.dest ? 'navigate' : 'idle';
}
