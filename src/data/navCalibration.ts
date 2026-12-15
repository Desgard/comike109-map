// 「当前位置」导航用的校准常量:各馆「地图坐标 → 米」的比例、「地图上方」对应的真北方位角,以及馆间连通表。
// 改数值请同时改来源和置信度。没有一项做过现场实测。
//
// 通用来源:
//  [OSM]  OpenStreetMap(2026-12 取,© OpenStreetMap contributors, ODbL)里东京 Big Sight 的室内馆轮廓:
//         東1 way/154080998、東2 154080992、東3 154080997、東7 577366025、西1 543043569、西2 543043570、
//         西3 543043572、西4 438218052、西 4F 建筑块 543043568、南展示場 740163677。
//         所有馆(含南展示場)的最小外接矩形轴线都是 56.4°–56.7° / 146.5°,即整个会场相对真北转了约 33.5°。
//  [OFF]  Big Sight 官方主办方设施图 https://www.bigsight.jp/organizer/facilities/pdf/E_S1_d.pdf :
//         南1 展示面积 5,000 m²,配指北针和南1/南2 并排的索引图(按图上长宽比推得每馆约 75 m × 67 m,南1→南2 约 146°)。
//  [APP]  本应用现有地图坐标:data/lookup/grid.ts(同人桌位网格)、data/site.json floorDefs(企业馆示意图)、
//         lib/route.ts 的门点与 ORIGIN(各馆在联图里的相对位置,据此判断每张图哪边朝哪)。
import type { HallId } from '../lib/lookup';

export type Confidence = 'medium' | 'low';

export interface HallCalibration {
  /** 地图 x / y 方向每单位对应的米数 */
  sx: number;
  sy: number;
  /** 地图「上方」(-y)指向的真北方位角,度,顺时针 */
  up: number;
  scale: Confidence;
  bearing: Confidence;
  source: string;
}

export const CALIBRATION: Record<HallId, HallCalibration> = {
  e1: { sx: 0.22, sy: 0.235, up: 146.5, scale: 'medium', bearing: 'medium', source: '[OSM] 東1 约 93×99 m 对应网格 395×413;东1↔东3 中心距 186 m 对应联图 856 单位。朝向:[OSM] 轴线 + [APP] Galleria 门在图下方、东3→东1 从左到右。' },
  e2: { sx: 0.22, sy: 0.235, up: 146.5, scale: 'medium', bearing: 'medium', source: '与东1 同一张联图、同一比例;[OSM] 东2↔东3 中心距 96 m 对应联图约 426 单位。网格比馆轮廓宽,边缘误差更大。' },
  e3: { sx: 0.22, sy: 0.235, up: 146.5, scale: 'medium', bearing: 'medium', source: '[OSM] 東3 约 94×97 m 对应网格 395×413。' },
  e7: { sx: 0.21, sy: 0.2, up: 326.5, scale: 'low', bearing: 'low', source: '估计:[OSM] 東7 轮廓不是矩形(外接约 142×126 m),网格范围与轮廓的对应关系不确定。[APP] 单馆图相对联图转了 180°,所以图上方约 326.5°。' },
  w1: { sx: 0.175, sy: 0.175, up: 146.5, scale: 'low', bearing: 'medium', source: '估计:[OSM] 西1 是 L 形(外接约 87×145 m),按长边对网格 798 单位折算。朝向:[OSM] 轴线 + 西1→西2 在图上从左到右。' },
  w2: { sx: 0.175, sy: 0.175, up: 146.5, scale: 'low', bearing: 'medium', source: '估计:[OSM] 西2 是 L 形(外接约 87×141 m),按长边对网格 798 单位折算。朝向:[OSM] 轴线 + [APP] 南馆方向的门在图上方。' },
  s1: { sx: 0.167, sy: 0.18, up: 146.5, scale: 'medium', bearing: 'medium', source: '[OFF] 每馆约 67×75 m 对应网格 401×418;朝向:[OFF] 指北针 + [OSM] 轴线,南2 在图上方。' },
  s2: { sx: 0.167, sy: 0.19, up: 146.5, scale: 'medium', bearing: 'medium', source: '[OFF] 每馆约 67×75 m 对应网格 402×387;朝向同南1。' },
  w: { sx: 0.135, sy: 0.155, up: 146.5, scale: 'low', bearing: 'low', source: '估计:底图是来源网站手绘的 L 形示意图,长宽比与 [OSM] 西3/西4 轮廓对不上,只按 4F 建筑块 128×145 m 粗折算。' },
  s: { sx: 0.155, sy: 0.175, up: 146.5, scale: 'low', bearing: 'low', source: '估计:底图是手绘示意图(外框 473×894),按 [OFF] 南3+南4 合计长约 150 m 粗折算。' },
};

/** 东京的磁偏角(度,东偏为正)。来源:国土地理院磁偏角一览图(2020.0 东京约西偏 7.5°)外推到 2026,±0.5°。 */
export const DECLINATION = -7.8;

// ---- 馆间连通表 ----

export interface LinkEnd {
  hall: HallId;
  /** lib/route.ts 里的门编号;null 表示现有数据里没有门点,用下面的估计坐标 */
  gate: string | null;
  at?: [number, number];
}

export type LinkKind = 'galleria' | 'eastNew' | 'eastWest' | 'atrium' | 'westSouth1F' | 'southCorridor' | 'escalatorWest' | 'escalatorSouth' | 'westSouth4F';

export interface HallLink {
  kind: LinkKind;
  a: LinkEnd;
  b: LinkEnd;
  /** 选路用的相对代价(大致按步行分钟) */
  cost: number;
  /** 出口点位置与动线的置信度 */
  confidence: Confidence;
  source: string;
}

const gate = (hall: HallId, code: string): LinkEnd => ({ hall, gate: code });
const est = (hall: HallId, x: number, y: number): LinkEnd => ({ hall, gate: null, at: [x, y] });

const G = '[APP] route.ts 的馆内通道参考点(原网页自编,非检票口);动线依据 [OSM] 建筑相对位置,未现场核实。';
const HANDBOOK = '[APP] route.ts 标为「手册双向出入口」的门点;';

export const LINKS: HallLink[] = [
  { kind: 'galleria', a: gate('e1', 'G03'), b: gate('e2', 'G02'), cost: 3, confidence: 'low', source: G },
  { kind: 'galleria', a: gate('e2', 'G02'), b: gate('e3', 'G01'), cost: 3, confidence: 'low', source: G },
  { kind: 'galleria', a: gate('e1', 'G03'), b: gate('e3', 'G01'), cost: 4, confidence: 'low', source: G },
  { kind: 'eastNew', a: gate('e3', 'G11'), b: gate('e7', 'G04'), cost: 6, confidence: 'low', source: `${G} 东7 经リンクスペース(OSM way/577366024)与东展示栋相连,具体走法可能绕经 2F。` },
  { kind: 'eastWest', a: gate('e1', 'G12'), b: gate('w1', 'G10'), cost: 10, confidence: 'low', source: `${G} 东西之间经会议栋一侧的连接通道,Comiket 期间常改为单向。` },
  { kind: 'atrium', a: gate('w1', 'G06'), b: gate('w2', 'G07'), cost: 3, confidence: 'low', source: G },
  { kind: 'westSouth1F', a: gate('w2', 'G13'), b: gate('s1', 'G08'), cost: 5, confidence: 'low', source: G },
  { kind: 'southCorridor', a: est('s1', 392, 208), b: gate('s2', 'G09'), cost: 3, confidence: 'low', source: `${G} 南1 一端没有现成门点,取与南2 走廊门相同一侧的中点,属估计。` },
  { kind: 'escalatorWest', a: gate('w1', 'G06'), b: gate('w', 'W05'), cost: 6, confidence: 'low', source: `${HANDBOOK} 扶梯位置与上下行方向未核实([OSM] 有西 1F / 4F アトリウム)。` },
  { kind: 'escalatorWest', a: gate('w2', 'G07'), b: gate('w', 'W05'), cost: 6, confidence: 'low', source: `${HANDBOOK} 扶梯位置与上下行方向未核实。` },
  { kind: 'escalatorSouth', a: est('s1', 392, 208), b: gate('s', 'S04'), cost: 6, confidence: 'low', source: `${HANDBOOK} 南1 一端为估计点,扶梯位置与上下行方向未核实。` },
  { kind: 'escalatorSouth', a: gate('s2', 'G09'), b: gate('s', 'S05'), cost: 6, confidence: 'low', source: `${HANDBOOK} 扶梯位置与上下行方向未核实。` },
  { kind: 'westSouth4F', a: gate('w', 'W10'), b: gate('s', 'S01'), cost: 5, confidence: 'medium', source: `${HANDBOOK} W10「西4 · 南馆方向」与 S01「南3 · 西馆方向」互为对口。当天是否单向未知。` },
];
