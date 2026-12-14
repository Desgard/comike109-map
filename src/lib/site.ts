// 页面源码里写死的静态资料,由 scripts/extract.mjs 生成。
import raw from '../data/site.json';

type Shape = [string, Record<string, string | number>, string?];
export type FloorKey = 'w' | 's';

export const site = raw as unknown as {
  zones: Record<string, string>;
  officialPositions: Record<string, [FloorKey, number, number]>;
  declared: Record<string, string>;
  aliases: Record<string, string>;
  icons: Record<string, [string, string][]>;
  sources: [string, string][];
  watch: [string, string, string][];
  cnNames: Record<string, string>;
  jpNames: Record<string, string>;
  /** 展台号 -> 日文角色名 -> 中文角色名 */
  localizedRoles: Record<string, Record<string, string>>;
  /** 展台号 -> [假名读音, 别名(| 分隔)] */
  boothSearch: Record<string, string[]>;
  /** Coser -> [假名读音, 别名] */
  peopleSearch: Record<string, string[]>;
  /** 日文角色名 -> 其他语言写法 */
  roleSearch: Record<string, string>;
  /** Coser -> [账号链接, 核实来源] */
  checkedSocials: Record<string, [string, string][]>;
  /** 同一人的不同写法 -> 主名字 */
  personAliases: Record<string, string>;
  /** 作者 TAKI(数据来源站主)的社交账号,见 lib/authors */
  ownerLinks: [string, string][];
  yostarPhoto: string;
  /** Coser -> [人像裁切框, 角色图裁切框],坐标基于 1200x625 海报 */
  yostarCrops: Record<string, [number[], number[]]>;
  /** 摄影区地图:box 是官方会场图(1414x1000)上的裁切框,park 是另画的示意图 */
  areas: Record<string, { name: string; box: number[]; where?: string; hint?: string; hours?: string[] }>;
  areaLinks: { guide: string; pdf: string; park: string };
  floorDefs: Record<FloorKey, { label: string; box: string; shapes: Shape[] }>;
};
