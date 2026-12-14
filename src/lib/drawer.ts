// 同人 Tab 底部抽屉的档位和吸附计算,纯函数。三档:收起 / 半开 / 全开,用下标 0 / 1 / 2 表示。
export type Detent = 0 | 1 | 2;
export const DETENTS: Detent[] = [0, 1, 2];
/** 收起时露出的高度:把手 + 人数一行 */
export const DRAWER_PEEK = 56;
export const HALF_RATIO = 0.4;
export const FULL_RATIO = 0.85;
/** 松手后按当前速度再「滑」这么久(秒)来预测落点,给一点惯性 */
const COAST = 0.14;

/** 容器高度 H 下三档的抽屉高度 */
export function drawerHeights(container: number): [number, number, number] {
  const full = Math.round(container * FULL_RATIO);
  const half = Math.round(container * HALF_RATIO);
  const peek = Math.min(DRAWER_PEEK, half);
  return [peek, Math.max(half, peek), Math.max(full, half)];
}

/**
 * 松手吸附:velocity 是抽屉高度变化速度(点/秒,向上拉为正)。
 * 先按惯性预测落点,再取最近的一档;速度够大(猛甩)至少移动一档。
 */
export function snapDetent(height: number, velocity: number, heights: readonly number[], from?: Detent): Detent {
  const target = height + velocity * COAST;
  let best = 0;
  for (let i = 1; i < heights.length; i++) if (Math.abs(heights[i] - target) < Math.abs(heights[best] - target)) best = i;
  if (from !== undefined && best === from && Math.abs(velocity) > 900) {
    best = Math.min(heights.length - 1, Math.max(0, from + (velocity > 0 ? 1 : -1)));
  }
  return best as Detent;
}

/** 拖动中的高度:超出两端时有阻尼,不会无限拉 */
export function dragHeight(raw: number, heights: readonly number[]): number {
  const lo = heights[0];
  const hi = heights[heights.length - 1];
  if (raw < lo) return lo - (lo - raw) * 0.25;
  if (raw > hi) return hi + (raw - hi) * 0.25;
  return raw;
}

/** 点把手:收起 -> 半开 -> 全开 -> 回半开 */
export const cycleDetent = (d: Detent, up: boolean): Detent => (up ? Math.min(2, d + 1) : Math.max(0, d - 1)) as Detent;
export const nextByTap = (d: Detent): Detent => (d === 0 ? 1 : d === 1 ? 2 : 1);

/** 点名单里的人:全开时降到半开(否则盖住地图),其余保持 */
export const detentForPick = (d: Detent): Detent => (d === 2 ? 1 : d);
/** 点地图标记:收起时升到半开,好看到名单 */
export const detentForMapTap = (d: Detent): Detent => (d === 0 ? 1 : d);
/** 返回键:全开先收到半开;否则不处理 */
export const detentForBack = (d: Detent): Detent | null => (d === 2 ? 1 : null);

export const parseDetent = (v: string | null): Detent => (v === '0' || v === '1' || v === '2' ? (Number(v) as Detent) : 1);
