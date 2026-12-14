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
  /** X 账号(小写) -> 粉丝数;负数表示只有约数 */
  xFollowers: Record<string, number>;
  /** 韩国 Coser 的日文名 -> [韩文艺名, 拉丁名, 中文名, 公开主页] */
  koreanPublicNames: Record<string, string[]>;
  /** Coser -> [国籍, 依据链接, 是否有独立报道] */
  profileNationalities: Record<string, [string, string, boolean?]>;
  /** X 账号(小写) -> [国籍, 依据链接] */
  nationalityByProfile: Record<string, [string, string]>;
  /** X 账号(小写) -> [头像地址, 来源页];最近核实的 X 公开头像 */
  recentPublicAvatars: Record<string, [string, string]>;
  /** X 账号(小写) -> [照片地址, 说明, 来源页];其他平台核实的本人公开照片 */
  crossPlatformPortraits: Record<string, [string, string, string]>;
  /** Coser -> [[账号链接, 核实来源]];非 X 平台的已核实账号 */
  crossPlatformAccounts: Record<string, [string, string][]>;
  /** DAY2 同人底图:馆 -> [图片地址, 左, 上, 右, 下](后四个是图上显示的官方 PDF 坐标范围) */
  circleMaps: Record<string, [string, number, number, number, number]>;
  circleNames: Record<string, string>;
  /** 区块假名 -> 区块中心的 PDF 坐标 */
  circleWest: Record<string, [number, number]>;
  circleSouth: Record<string, [number, number]>;
  /** 区块假名 + 两位桌号 -> 桌位坐标 */
  circleExact: Record<string, [number, number]>;
  floorDefs: Record<FloorKey, { label: string; box: string; shapes: Shape[] }>;
};
