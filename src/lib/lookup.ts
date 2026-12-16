// 摊位查询:同人摊位网格、各日社团名录、搜索、标签点。移植自原网页的 lookup,纯函数。
// 数据在 data/lookup/*.ts 里是字符串模块,只在打开查询页时才 require、解析。
import { fold } from './text';
import type { Place } from './types';

/** 同人区的 8 个馆 + 企业区的西 3/4、南 3/4 */
export const CIRCLE_HALLS = ['e1', 'e2', 'e3', 'e7', 'w1', 'w2', 's1', 's2'] as const;
export const CORP_HALLS = ['w', 's'] as const;
export const ALL_HALLS = [...CIRCLE_HALLS, ...CORP_HALLS] as const;
export type HallId = (typeof ALL_HALLS)[number];
export const isHall = (v: unknown): v is HallId => ALL_HALLS.includes(v as HallId);
export const isCircleHall = (h: string) => (CIRCLE_HALLS as readonly string[]).includes(h);
export const DAYS3 = ['29', '30', '31'] as const;
/** 三天搜索的日期顺序:当前日期在前,其余按日期 */
export const searchDays = (day: string): string[] => [day, ...DAYS3.filter((d) => d !== day)];

/** 网格:馆 -> [宽, 高, {区块 -> [编号锚点[[起始号, x, y]…], 缺号]}] */
export type Grid = Record<string, [number, number, Record<string, [[number, number, number][], number[]]>]>;

export interface Cell {
  /** 区块假名 + 两位桌号,如 ア01 */
  booth: string;
  hall: string;
  x: number;
  y: number;
  block: string;
}

/** 同人格子的边长(地图单位) */
export const CELL = 9.5;

/** 按锚点之间直线插值生成每个桌位的中心坐标(与原网页一致) */
export function buildCells(grid: Grid): Cell[] {
  const cells: Cell[] = [];
  for (const [hall, [, , blocks]] of Object.entries(grid)) {
    for (const [block, [runs, skip]] of Object.entries(blocks)) {
      for (let i = 0; i < runs.length; i++) {
        const [n, u, v] = runs[i];
        const [next, a, b] = runs[i + 1] ?? [n + 1, u, v];
        for (let j = n; j < next; j++) {
          if (skip.includes(j)) continue;
          const ratio = (j - n) / (next - n);
          cells.push({ booth: block + String(j).padStart(2, '0'), hall, block, x: Math.round(u + (a - u) * ratio), y: Math.round(v + (b - v) * ratio) });
        }
      }
    }
  }
  return cells;
}

/** 某日是否有这个区块(30 日没有き区,31 日没有イ、N、O 区) */
export const openOn = (block: string, day: string) => !((day === '30' && block === 'き') || (day === '31' && ['イ', 'N', 'O'].includes(block)));

export interface Circle {
  /** a / b / ab */
  suffix: string;
  brand: string;
  author: string;
  genre: string;
  /** コミケラボ上的社团编号 */
  id: number;
}

const BASE = 24_000_000;

/** 解析 extract-lookup 生成的某日名录:摊位号 -> 社团 */
export function parseDirectory(text: string, genres: string[]): Map<string, Circle[]> {
  const map = new Map<string, Circle[]>();
  for (const line of text.split('\n')) {
    const [code, ...rows] = line.split('\t');
    if (!code) continue;
    map.set(
      code,
      rows.map((row) => {
        const [suffix, brand, author, genre, id] = row.split('¦');
        return { suffix, brand, author: author || brand, genre: genres[Number(genre)] ?? '', id: parseInt(id, 16) + BASE };
      }),
    );
  }
  return map;
}

export const circlePage = (id: number) => `https://comicmarket-labo.com/c109/circle/${id}/`;
export const dayPage = (day: string) => `https://comicmarket-labo.com/c109/day${Number(day) - 28}/`;
export const spaceId = (day: string, booth: string) => `space/${day}/${booth}`;
export const parseSpaceId = (id: string): { day: string; booth: string } | null => {
  const m = /^space\/(29|30|31)\/(.+)$/.exec(id);
  return m ? { day: m[1], booth: m[2] } : null;
};

export interface Space extends Cell {
  id: string;
  day: string;
  circles: Circle[];
  /** 本站已核实的 Coser 摊位记录 */
  places: Place[];
  /** 社团名,没有就是空 */
  brand: string;
  search: string;
}

/** App 里同人摊位记录的摊位号 -> 桌位码(如「西1 め13ab」-> め13) */
export const circleCode = (booth: string) => booth.normalize('NFKC').match(/([A-Za-zぁ-んァ-ン]\d{2})(?:ab|[ab])?$/)?.[1];

/** 某日有的桌位:格子 + 名录 + 本站已核实的同人摊位记录 */
export function spacesOn(cells: Cell[], directory: Map<string, Circle[]>, places: Place[], day: string): Space[] {
  const exhibitors = new Map<string, Place[]>();
  for (const p of places) {
    if (p.kind !== 'circle' || !p.entries.some((e) => e.dates.includes(day))) continue;
    const code = circleCode(p.booth);
    if (code) exhibitors.set(code, [...(exhibitors.get(code) ?? []), p]);
  }
  return cells
    .filter((c) => openOn(c.block, day))
    .map((c) => {
      const circles = directory.get(c.booth) ?? [];
      const here = exhibitors.get(c.booth) ?? [];
      const labels = [...new Set([...circles.map((r) => r.brand), ...here.map((p) => p.name)])];
      return {
        ...c,
        id: spaceId(day, c.booth),
        day,
        circles,
        places: here,
        brand: labels.join(' / '),
        search: fold([c.booth, ...labels, ...circles.flatMap((r) => [r.author, r.genre]), ...here.flatMap((p) => p.entries.map((e) => e.coser))].join(' ')),
      };
    });
}

export interface Query {
  /** 摊位号精确匹配(如 ア1 -> ア01) */
  code: string;
  /** 只给一个假名/字母:匹配整个区块 */
  block: string;
  term: string;
}

/** 解析搜索词:可带馆名前缀(如「东2 ア1」),单个假名/字母按区块,其余按文字 */
export function parseQuery(raw: string): Query {
  const q = raw
    .normalize('NFKC')
    .trim()
    .replace(/^(?:东|東|西|南)\s*\d?\s*(?:馆|ホール)?\s*(?=[ぁ-んァ-ンa-zA-Z]\d)/, '')
    .replace(/\s/g, '');
  const m = q.match(/^([ぁ-んァ-ンa-zA-Z])(\d{1,2})(?:ab|[ab])?$/);
  return { code: m ? m[1] + m[2].padStart(2, '0') : '', block: q.length === 1 && /[a-zA-Zぁ-んァ-ン]/.test(q) ? q : '', term: fold(q) };
}

export function searchSpaces(spaces: Space[], raw: string): Space[] {
  if (!raw.trim()) return [];
  const q = parseQuery(raw);
  return spaces
    .filter((s) => (q.code ? s.booth === q.code : q.block ? s.block === q.block : s.search.includes(q.term)))
    .sort((a, b) => Number(b.booth === q.code) - Number(a.booth === q.code));
}

// ---- 标签点(只存本机) ----

export interface Pin {
  key: string;
  side: HallId;
  name: string;
  x: number;
  y: number;
}
export const PIN_KEY = 'c109.lookup.pins.v1';

export function parsePins(text: string | null): Pin[] {
  try {
    const saved = JSON.parse(text ?? '');
    if (!Array.isArray(saved)) return [];
    return saved.filter((p): p is Pin => !!p && isHall(p.side) && typeof p.key === 'string' && typeof p.name === 'string' && Number.isFinite(p.x) && Number.isFinite(p.y));
  } catch {
    return [];
  }
}

export const upsertPin = (pins: Pin[], pin: Pin): Pin[] => [...pins.filter((p) => p.key !== pin.key), pin];

/** 点命中:格子是 CELL 见方,点到离得最近、落在容差内的 */
export function hitCell<T extends { x: number; y: number }>(cells: T[], x: number, y: number, slop = CELL / 2): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const c of cells) {
    const d = Math.max(Math.abs(c.x - x), Math.abs(c.y - y));
    if (d <= slop && d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}

// ---- 数据加载(惰性) ----

export interface LookupData {
  grid: Grid;
  cells: Cell[];
  /** 企业展位号 -> [宽, 高] */
  sizes: Record<string, [number, number]>;
  genres: string[];
}

let cached: LookupData | undefined;
export function loadLookup(): LookupData {
  if (!cached) {
    // 数据模块很大,放到真正打开查询页时才加载
    const { GRID, SIZES } = require('../data/lookup/grid') as typeof import('../data/lookup/grid');
    const { GENRES } = require('../data/lookup/directory') as typeof import('../data/lookup/directory');
    const grid = JSON.parse(GRID) as Grid;
    cached = { grid, cells: buildCells(grid), sizes: JSON.parse(SIZES), genres: GENRES };
  }
  return cached;
}

const directories = new Map<string, Map<string, Circle[]>>();
export function loadDirectory(day: string): Map<string, Circle[]> {
  let map = directories.get(day);
  if (!map) {
    const { DIRECTORY } = require('../data/lookup/directory') as typeof import('../data/lookup/directory');
    map = parseDirectory(DIRECTORY[day] ?? '', loadLookup().genres);
    directories.set(day, map);
  }
  return map;
}
