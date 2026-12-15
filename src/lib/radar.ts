// 雷达图风格地图的纯逻辑:风格存档、方格网、表盘换算。tests/radar.test.ts 覆盖。
export type MapStyle = 'official' | 'radar';
export const MAP_STYLE_KEY = 'mapStyle.v1';
export const parseMapStyle = (saved: string | null | undefined): MapStyle => (saved === 'radar' ? 'radar' : 'official');

/** 方格边长(屏幕点):随缩放连续变化,但总落在 [min, 2*min) 之间,放大时格子一分为二 */
export function gridStep(scale: number, min = 30): number {
  if (!(scale > 0) || !Number.isFinite(scale)) return min;
  const k = Math.log2(scale);
  return min * 2 ** (k - Math.floor(k));
}

/** 正交方格线的 SVG path(屏幕坐标)。origin 是地图原点的屏幕位置,线跟着地图走。 */
export function gridPath(width: number, height: number, step: number, originX: number, originY: number): string {
  const first = (o: number) => ((o % step) + step) % step;
  let d = '';
  for (let x = first(originX); x <= width; x += step) d += `M${+x.toFixed(1)} 0V${height}`;
  for (let y = first(originY); y <= height; y += step) d += `M0 ${+y.toFixed(1)}H${width}`;
  return d;
}

/**
 * 表盘里以用户为中心的换算:north-up 米制平面里的点 -> 表盘坐标(圆心 0,0)。
 * heading 为设备朝向(度),盘面转到「前方朝上」;rangeM 是圆心到盘边代表的米数。
 * 超出盘面的点收到 rim 半径上,outside 为 true。
 */
export function dialPoint(me: { x: number; y: number }, p: { x: number; y: number }, heading: number, rangeM: number, radius: number, rim = 0.88) {
  const dx = p.x - me.x;
  const dy = p.y - me.y;
  const r = (-heading * Math.PI) / 180;
  let x = ((dx * Math.cos(r) - dy * Math.sin(r)) / rangeM) * radius;
  let y = ((dx * Math.sin(r) + dy * Math.cos(r)) / rangeM) * radius;
  const d = Math.hypot(x, y);
  const outside = d > radius * rim;
  if (outside) {
    x *= (radius * rim) / d;
    y *= (radius * rim) / d;
  }
  return { x, y, outside };
}
