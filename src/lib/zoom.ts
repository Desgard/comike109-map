// 图片查看器的双指缩放与平移。坐标以视口中心为原点,x/y 是图片的位移。纯函数,tests/zoom.test.ts 里有测试。
export interface Zoom {
  scale: number;
  x: number;
  y: number;
}
type Size = { width: number; height: number };

export const MAX_ZOOM = 5;
export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };

const within = (v: number, limit: number) => (limit > 0 ? Math.min(limit, Math.max(-limit, v)) : 0);

/** 倍率限制在 1~MAX_ZOOM;位移限制在图片边缘不离开视口内侧(图比视口小的方向保持居中)。image 未知时按铺满视口算。 */
export function clampZoom(z: Zoom, view: Size, image?: Size | null): Zoom {
  const scale = Math.min(MAX_ZOOM, Math.max(1, z.scale));
  let { width, height } = view;
  if (image && image.width > 0 && image.height > 0) {
    const fit = Math.min(view.width / image.width, view.height / image.height);
    width = image.width * fit;
    height = image.height * fit;
  }
  return { scale, x: within(z.x, (width * scale - view.width) / 2), y: within(z.y, (height * scale - view.height) / 2) };
}

/** 以视口内的点 (fx, fy)(左上角为原点)为焦点缩放 factor 倍,焦点下的那一点保持不动 */
export function pinchZoom(z: Zoom, factor: number, fx: number, fy: number, view: Size, image?: Size | null): Zoom {
  const scale = Math.min(MAX_ZOOM, Math.max(1, z.scale * factor));
  const k = scale / z.scale;
  const px = fx - view.width / 2;
  const py = fy - view.height / 2;
  return clampZoom({ scale, x: px - (px - z.x) * k, y: py - (py - z.y) * k }, view, image);
}

export const panZoom = (z: Zoom, dx: number, dy: number, view: Size, image?: Size | null): Zoom =>
  clampZoom({ ...z, x: z.x + dx, y: z.y + dy }, view, image);
