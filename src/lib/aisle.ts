// 全馆联图几何与栅格通道寻路。移植自原网页 lookup 的 aisles / transferLeg:
// 把场馆轮廓栅格化为可走区域,挖掉桌位和展台,在剩下的格子里做 BFS;跨层/跨区的一段走固定的示意连通线。
// 纯函数。BFS 写成生成器,界面用 runSliced 分片执行,不长时间占住 JS 线程。tests/aisle.test.ts 覆盖。
import { CELL, type LookupData, openOn } from './lookup';
import { type Box, parseBox } from './mapGeometry';
import { arrivalLink, gateBy, type Sheet, sheetOf, type Stop, world } from './route';
import { site } from './site';

export type XY = [number, number];

export const ATLAS: Box = { x: -675, y: -1260, w: 5260, h: 2540 };
export const SHEETS: Record<Sheet, { dx: number; bounds: Box }> = {
  east: { dx: 0, bounds: { x: -560, y: -34, w: 1825, h: 1155 } },
  ws: { dx: 1590, bounds: { x: 1578, y: -951, w: 1010, h: 1799 } },
  corp: { dx: 3020, bounds: { x: 3030, y: -1080, w: 1290, h: 2040 } },
};

/** 各区的地板轮廓(区内坐标,横向再加 SHEETS[].dx);link 是连接通道 */
export const FLOORS: Record<Sheet, { d: string; link?: boolean }[]> = {
  east: [
    { d: 'M-347 411H1249V476H-146V488H-370Z', link: true },
    { d: 'M0 0H1251V414H0Z' },
    { d: 'M-550 741L-389 483H-45V1109H-550Z' },
    { d: 'M-360 415L-264 244H-48L-122 415Z' },
  ],
  ws: [
    { d: 'M740 -108V0H894V-108Z', link: true },
    { d: 'M538 -910H952V-99H538Z' },
    { d: 'M206 313H777V812H206Z', link: true },
    { d: 'M0 0H430V257H317V294H257V799H0Z' },
    { d: 'M554 0H984V799H725V294H665V257H554Z' },
  ],
  corp: [{ d: 'M828 -182H924V49H828Z', link: true }],
};

/** 只含 M L H V Z(绝对坐标)的路径 -> 顶点 */
export function pathPoints(d: string, ox = 0, oy = 0): XY[] {
  const tokens = d.match(/[MLHVZ]|-?[\d.]+/g) ?? [];
  let x = 0;
  let y = 0;
  const points: XY[] = [];
  for (let i = 0; i < tokens.length; ) {
    const op = tokens[i++];
    if (op === 'Z') break;
    if (op !== 'V') x = Number(tokens[i++]);
    if (op !== 'H') y = Number(tokens[i++]);
    points.push([ox + x, oy + y]);
  }
  return points;
}

/** 一个区所有可走轮廓的顶点(联图坐标)。企业区另加西 3/4、南 3/4 的楼层轮廓 */
export function sheetFloors(sheet: Sheet): { points: XY[]; link: boolean }[] {
  const out = FLOORS[sheet].map((f) => ({ points: pathPoints(f.d, SHEETS[sheet].dx), link: !!f.link }));
  if (sheet === 'corp') for (const id of ['w', 's'] as const) out.push({ points: pathPoints(String(site.floorDefs[id].shapes[0][1].d), ...world(id, 0, 0)), link: false });
  return out;
}

export interface Table {
  /** 同人桌位码 / 企业展台号 */
  code: string;
  sheet: Sheet;
  /** 左上角与宽高(联图坐标);code 为空的是纯障碍物 */
  box: Box;
}

/** 某日全部桌位与企业展台的占地 */
export function tablesOn(lookup: Pick<LookupData, 'cells' | 'sizes'>, day: string): Table[] {
  const out: Table[] = [];
  const add = (code: string, hall: string, u: number, v: number, w: number, h: number) => {
    const [x, y] = world(hall, u, v);
    out.push({ code, sheet: sheetOf(hall), box: { x: x - w / 2, y: y - h / 2, w, h } });
  };
  for (const c of lookup.cells) if (openOn(c.block, day)) add(c.booth, c.hall, c.x, c.y, CELL, CELL);
  for (const [num, [floor, x, y]] of Object.entries(site.officialPositions)) add(num, floor, x, y, ...(lookup.sizes[num] ?? ([11, 10] as [number, number])));
  // 南 3/4 中间不可走的一块
  out.push({ code: '', sheet: 'corp', box: { x: SHEETS.corp.dx + 801, y: -1017, w: 377, h: 108 } });
  return out;
}

/** 栅格边长(地图单位) */
export const STEP = 2;
/** BFS 每展开这么多格让出一次 */
const CHUNK = 8000;

export interface Grid {
  left: number;
  top: number;
  W: number;
  H: number;
  /** 0 不可走,1 可走(2 是搜索期间临时标的终点) */
  open: Uint8Array;
  parent: Int32Array;
  queue: Int32Array;
  /** code -> 占地的格范围 [左, 右, 上, 下](含) */
  edges: Map<string, [number, number, number, number]>;
}

export function buildGrid(sheet: Sheet, tables: Table[]): Grid {
  const { x: left, y: top, w, h } = SHEETS[sheet].bounds;
  const W = Math.ceil(w / STEP);
  const H = Math.ceil(h / STEP);
  const open = new Uint8Array(W * H);
  for (const { points } of sheetFloors(sheet)) {
    const p = points.map(([x, y]) => [(x - left) / STEP, (y - top) / STEP]);
    for (let j = 1; j < H - 1; j++) {
      const hits: number[] = [];
      for (let k = 0; k < p.length; k++) {
        const [a, b] = p[k];
        const [c, e] = p[(k + 1) % p.length];
        if (b > j !== e > j) hits.push(a + ((j - b) * (c - a)) / (e - b));
      }
      hits.sort((a, b) => a - b);
      for (let t = 0; t + 1 < hits.length; t += 2) {
        const from = Math.max(1, Math.ceil(hits[t]));
        const to = Math.min(W - 1, Math.ceil(hits[t + 1]));
        if (to > from) open.fill(1, j * W + from, j * W + to);
      }
    }
  }
  const edges: Grid['edges'] = new Map();
  for (const t of tables) {
    if (t.sheet !== sheet) continue;
    const l = Math.floor((t.box.x - left) / STEP);
    const r = Math.ceil((t.box.x + t.box.w - left) / STEP);
    const a = Math.floor((t.box.y - top) / STEP);
    const b = Math.ceil((t.box.y + t.box.h - top) / STEP);
    for (let j = Math.max(0, a); j <= Math.min(H - 1, b); j++) open.fill(0, j * W + Math.max(0, l), j * W + Math.min(W - 1, r) + 1);
    if (t.code) edges.set(t.code, [l, r, a, b]);
  }
  return { left, top, W, H, open, edges, parent: new Int32Array(W * H), queue: new Int32Array(W * H) };
}

/** 可以站着开始 / 结束的格子:门取离它最近的可走格,桌位取四周贴着的可走格 */
function access(g: Grid, stop: Pick<Stop, 'booth'>): number[] {
  const { W, H, open } = g;
  const list: number[] = [];
  const add = (i: number, j: number) => {
    if (i >= 0 && i < W && j >= 0 && j < H && open[j * W + i]) list.push(j * W + i);
  };
  if (stop.booth.startsWith('@')) {
    const gate = gateBy(stop.booth.slice(1));
    if (!gate) return [];
    const [u, v] = world(gate.hall, gate.x, gate.y);
    const gx = Math.round((u - g.left) / STEP);
    const gy = Math.round((v - g.top) / STEP);
    for (let radius = 0; radius <= 15 && !list.length; radius++) {
      for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) add(gx + i, gy + j);
    }
    return list;
  }
  const edge = g.edges.get(stop.booth);
  if (!edge) return [];
  const [l, r, a, b] = edge;
  for (let j = a; j <= b; j++) {
    add(l - 1, j);
    add(r + 1, j);
  }
  for (let i = l; i <= r; i++) {
    add(i, a - 1);
    add(i, b + 1);
  }
  return list;
}

/** 同一区内两站之间沿通道的折线(只留拐点,联图坐标);走不通返回 [] */
export function* walkSteps(g: Grid, from: Pick<Stop, 'booth'>, to: Pick<Stop, 'booth'>): Generator<void, XY[]> {
  const { W, open, parent, queue } = g;
  const goal = access(g, to);
  const start = access(g, from);
  if (!goal.length || !start.length) return [];
  parent.fill(-1);
  yield;
  let head = 0;
  let tail = 0;
  for (const i of start) {
    if (parent[i] !== -1) continue;
    queue[tail++] = i;
    parent[i] = i;
  }
  for (const i of goal) open[i] = 2;
  let end = -1;
  try {
    while (head < tail) {
      const i = queue[head++];
      if (open[i] === 2) {
        end = i;
        break;
      }
      // 四邻;边框一圈永远不可走,不用判断换行
      let j = i - 1;
      if (open[j] && parent[j] === -1) { parent[j] = i; queue[tail++] = j; }
      j = i + 1;
      if (open[j] && parent[j] === -1) { parent[j] = i; queue[tail++] = j; }
      j = i - W;
      if (open[j] && parent[j] === -1) { parent[j] = i; queue[tail++] = j; }
      j = i + W;
      if (open[j] && parent[j] === -1) { parent[j] = i; queue[tail++] = j; }
      if (head % CHUNK === 0) yield;
    }
  } finally {
    // 中途被取消也要把终点标记复原,栅格是缓存复用的
    for (const i of goal) open[i] = 1;
  }
  const points: XY[] = [];
  if (end !== -1) {
    for (let i = end, dir = 0; ; i = parent[i]) {
      const delta = parent[i] - i;
      if (delta !== dir || !delta) points.push([g.left + (i % W) * STEP, g.top + Math.floor(i / W) * STEP]);
      if (!delta) break;
      dir = delta;
    }
  }
  return points.reverse();
}

// ---- 跨区 ----

const westHub: XY = [2082, 790];
const transfer: XY = [2082, 957];
export const EAST_BRIDGE: XY[] = [[1222, 450], [1405, 450], [1405, 957], transfer, westHub];
export const UPPER_BRIDGE: XY[] = [westHub, transfer, [2830, 957], [3530, 957], [3530, 477], [3420, 477]];

/** 从 a 区到 b 区的示意连通线(方向与行走方向一致) */
export function bridgeBetween(a: Sheet, b: Sheet): XY[] {
  if (a === b) return [];
  const links = a === 'ws' || b === 'ws' ? (a === 'east' || b === 'east' ? EAST_BRIDGE : UPPER_BRIDGE) : [...EAST_BRIDGE.slice(0, -1), ...UPPER_BRIDGE.slice(2)];
  return a === 'east' || b === 'corp' ? links : [...links].reverse();
}

export interface Leg {
  /** 沿通道的折线,跨区时是出发区、到达区各一条 */
  walks: XY[][];
  /** 跨区的示意连通线;同区为空 */
  bridge: XY[];
  /** false:至少一段没算出通道路径 */
  complete: boolean;
}

export function* legSteps(grid: (sheet: Sheet) => Grid, p: Stop, q: Stop): Generator<void, Leg> {
  const a = sheetOf(p.hall);
  const b = sheetOf(q.hall);
  const same = (x: Stop, y: { code: string }) => x.booth === `@${y.code}`;
  if (a === b) {
    const pts = p.booth === q.booth ? [] : yield* walkSteps(grid(a), p, q);
    return { walks: pts.length ? [pts] : [], bridge: [], complete: p.booth === q.booth || pts.length > 0 };
  }
  const exit = arrivalLink(q, p)!.gate;
  const enter = arrivalLink(p, q)!.gate;
  // 起点 / 终点本身就是接续的门时,这一侧不用走
  const out = same(p, exit) ? [] : yield* walkSteps(grid(a), p, { booth: `@${exit.code}` });
  const into = same(q, enter) ? [] : yield* walkSteps(grid(b), { booth: `@${enter.code}` }, q);
  return { walks: [out, into].filter((w) => w.length), bridge: bridgeBetween(a, b), complete: (same(p, exit) || out.length > 0) && (same(q, enter) || into.length > 0) };
}

/** 同一天的栅格按区惰性建立并缓存 */
export function gridsFor(lookup: Pick<LookupData, 'cells' | 'sizes'>, day: string): (sheet: Sheet) => Grid {
  const made = new Map<Sheet, Grid>();
  let tables: Table[] | undefined;
  return (sheet) => {
    let g = made.get(sheet);
    if (!g) made.set(sheet, (g = buildGrid(sheet, (tables ??= tablesOn(lookup, day)))));
    return g;
  };
}

/**
 * 分片跑一个生成器:每累计 budget 毫秒就让出一次事件循环,触摸和动画不会被卡住。
 * cancelled 返回 true 时停止并返回 null。
 */
export async function runSliced<T>(gen: Generator<void, T>, cancelled: () => boolean, budget = 8, pause: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))): Promise<T | null> {
  let since = Date.now();
  for (;;) {
    if (cancelled()) {
      gen.return(undefined as T);
      return null;
    }
    const step = gen.next();
    if (step.done) return step.value;
    if (Date.now() - since >= budget) {
      await pause();
      since = Date.now();
    }
  }
}

export const atlasBox = parseBox(`${ATLAS.x} ${ATLAS.y} ${ATLAS.w} ${ATLAS.h}`);
