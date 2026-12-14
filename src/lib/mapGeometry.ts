// 地图的视口换算、展位方块尺寸和点击命中,纯函数。
export interface Box { x: number; y: number; w: number; h: number }
export interface Size { width: number; height: number }
/** 视口中心(地图坐标)和缩放(屏幕点 / 地图单位) */
export interface Camera { cx: number; cy: number; scale: number }
export interface Booth { num: string; x: number; y: number; size: number }

export const parseBox = (box: string): Box => {
  const [x, y, w, h] = box.split(' ').map(Number);
  return { x, y, w, h };
};

export const fitScale = (box: Box, view: Size) => Math.min(view.width / box.w, view.height / box.h);
export const MAX_ZOOM = 8;

export function clampCamera(c: Camera, box: Box, view: Size): Camera {
  const min = fitScale(box, view);
  const scale = Math.min(min * MAX_ZOOM, Math.max(min, c.scale));
  // 画面比地图窄时允许在地图内平移,比地图宽时居中
  const axis = (value: number, start: number, length: number, visible: number) =>
    visible >= length
      ? start + length / 2
      : Math.min(start + length - visible / 2, Math.max(start + visible / 2, value));
  return {
    scale,
    cx: axis(c.cx, box.x, box.w, view.width / scale),
    cy: axis(c.cy, box.y, box.h, view.height / scale),
  };
}

export const viewBoxOf = (c: Camera, view: Size) =>
  `${c.cx - view.width / c.scale / 2} ${c.cy - view.height / c.scale / 2} ${view.width / c.scale} ${view.height / c.scale}`;

export const screenToMap = (c: Camera, view: Size, sx: number, sy: number) => ({
  x: c.cx + (sx - view.width / 2) / c.scale,
  y: c.cy + (sy - view.height / 2) / c.scale,
});

/** 以屏幕某点为锚缩放 */
export function zoomAt(c: Camera, view: Size, factor: number, sx: number, sy: number): Camera {
  const anchor = screenToMap(c, view, sx, sy);
  const scale = c.scale * factor;
  return { scale, cx: anchor.x - (sx - view.width / 2) / scale, cy: anchor.y - (sy - view.height / 2) / scale };
}

/** 按与最近邻的距离决定每个展位方块的边长,避免相邻方块重叠。 */
export function layoutBooths(points: { num: string; x: number; y: number }[], max = 22): Booth[] {
  return points.map((p) => {
    let size = max;
    for (const q of points) {
      if (q === p) continue;
      size = Math.min(size, Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) - 0.8);
    }
    return { ...p, size: Math.max(size, 9) };
  });
}

/** 点击命中:离点最近且在手指容差内的展位。 */
export function hitBooth(booths: Booth[], x: number, y: number, slop: number): Booth | null {
  let best: Booth | null = null;
  let bestDistance = Infinity;
  for (const b of booths) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= Math.max(b.size / 2, slop) && d < bestDistance) {
      best = b;
      bestDistance = d;
    }
  }
  return best;
}

/** 把某个地图点放到画面中心,缩放为「全图适配倍率」的 mult 倍(会夹在合法范围内) */
export function focusCamera(box: Box, view: Size, at: [number, number], mult: number): Camera {
  return clampCamera({ cx: at[0], cy: at[1], scale: fitScale(box, view) * mult }, box, view);
}

/** 两个镜头之间插值;缩放按对数插值,放大缩小的手感一致 */
export function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  const k = Math.min(1, Math.max(0, t));
  return { cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k, scale: a.scale * (b.scale / a.scale) ** k };
}

export const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** 地图点在当前镜头下的屏幕位置 */
export function mapToScreen(c: Camera, view: Size, px: number, py: number) {
  return { left: (px - c.cx) * c.scale + view.width / 2, top: (py - c.cy) * c.scale + view.height / 2 };
}
