// 小猫跳跃游戏的运动和碰撞,纯函数。时间单位秒,长度单位 pt。
// 画面由原生驱动按同一套公式播放,JS 只拿时间算碰撞和分数。

export const CAT_X = 36;
export const CAT_W = 52;
/** 一次起跳的滞空时间和最高点 */
export const AIR = 0.7;
export const JUMP = 110;
/** 一局最长时间,到点算结束 */
export const MAX_TIME = 600;

const V0 = 240;
const ACCEL = 6;
const VMAX = 560;
const RAMP = (VMAX - V0) / ACCEL;

export const speedAt = (t: number) => Math.min(V0 + ACCEL * t, VMAX);
export const distanceAt = (t: number) =>
  t < RAMP ? V0 * t + (ACCEL * t * t) / 2 : V0 * RAMP + (ACCEL * RAMP * RAMP) / 2 + VMAX * (t - RAMP);
export const scoreAt = (t: number) => Math.floor(distanceAt(t) / 10);

/** 给原生插值用的 时间→路程 折线:加速段每秒一个点,之后匀速 */
export function distanceCurve() {
  const input = [...Array.from({ length: Math.ceil(RAMP) }, (_, i) => i), RAMP, MAX_TIME];
  return { input, output: input.map(distanceAt) };
}

/** 起跳 since 秒后离地高度;没在空中为 0 */
export function heightAt(since: number) {
  const p = since / AIR;
  return p > 0 && p < 1 ? JUMP * 4 * p * (1 - p) : 0;
}

export const KINDS = { box: { w: 36, h: 30 }, cone: { w: 26, h: 36 }, bag: { w: 30, h: 40 } } as const;
export type Kind = keyof typeof KINDS;
export interface Obstacle {
  /** 左边缘在跑道上的位置;屏幕坐标 = x - 路程 */
  x: number;
  kind: Kind;
}

/** 整局的障碍,间距总是大于一次起跳飞过的距离 */
export function makeCourse(random: () => number = Math.random): Obstacle[] {
  const kinds = Object.keys(KINDS) as Kind[];
  const end = distanceAt(MAX_TIME);
  const course: Obstacle[] = [];
  for (let x = 640; x < end; ) {
    course.push({ x, kind: kinds[Math.floor(random() * kinds.length)] });
    // 越靠后速度越快;用匀加速的 v² = v0² + 2ax 估这一处的速度
    const v = Math.min(Math.sqrt(V0 * V0 + 2 * ACCEL * x), VMAX);
    x += v * AIR + 120 + random() * 260;
  }
  return course;
}

// 判定框比画面小一圈,擦边不算
const INSET_X = 12;
const INSET_Y = 8;

export function hits(t: number, jumpedAt: number, course: readonly Obstacle[]) {
  const d = distanceAt(t);
  const y = heightAt(t - jumpedAt);
  return course.some((o) => {
    const left = o.x - d;
    const { w, h } = KINDS[o.kind];
    return left < CAT_X + CAT_W - INSET_X && left + w > CAT_X + INSET_X && y < h - INSET_Y;
  });
}

/** from 到 to 之间有没有撞上;掉帧时按小步补查,不会穿过去。返回撞上的时刻 */
export function crashTime(from: number, to: number, jumpedAt: number, course: readonly Obstacle[]): number | undefined {
  for (let t = from; t < to; t += 1 / 120) if (hits(t, jumpedAt, course)) return t;
  return hits(to, jumpedAt, course) ? to : undefined;
}

/** 彩蛋连点计数:两次间隔超过 1.5 秒重新从 1 数 */
export const tapStreak = (prev: { count: number; at: number }, now: number) => ({ count: now - prev.at <= 1500 ? prev.count + 1 : 1, at: now });
export const TAPS_TO_PLAY = 5;
