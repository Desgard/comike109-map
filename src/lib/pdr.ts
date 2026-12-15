// 行人航位推算的纯逻辑:步伐检测、陀螺仪 + 指南针互补滤波、姿态/读数检查、位移换算回地图坐标。
// 不碰原生模块,参数在 data/pdrConfig.ts,接传感器的部分在 components/useWalkSensors.ts。tests/pdr.test.ts 覆盖。
import { CALIBRATION } from '../data/navCalibration';
import { PDR, type PdrConfig } from '../data/pdrConfig';
import type { HallId } from './lookup';
import { initialNav, magneticHeading, type NavAction, type NavState, navReduce, phaseOf, smoothAngle, trueHeading, upFromAccelerometer } from './nav';

type Vec = { x: number; y: number; z: number };
type XY = { x: number; y: number };

/** 一阶低通的系数,与采样间隔无关 */
const gain = (dtMs: number, tauMs: number) => 1 - Math.exp(-dtMs / tauMs);

/** 从 p 朝真北方位角 bearing 走 meters 米后的地图坐标。是 nav.ts 里 bearingBetween / distanceBetween 的逆运算。 */
export function advance(hall: HallId, p: XY, bearing: number, meters: number): XY {
  const c = CALIBRATION[hall];
  const r = ((bearing - c.up) * Math.PI) / 180;
  return { x: p.x + (meters * Math.sin(r)) / c.sx, y: p.y - (meters * Math.cos(r)) / c.sy };
}

/**
 * 步伐检测:合加速度(与手机怎么拿无关)去掉慢速基线后找峰,滞回 + 不应期,连续几个节奏正常的峰才确认在走路。
 * feed 返回这一条读数新确认了几步(确认的那一刻会把前面攒的几步一起返回)。
 */
export class StepDetector {
  private t: number | null = null;
  private smooth = 1;
  private base = 1;
  private high = false;
  private peakV = 0;
  private peakT = 0;
  private quietUntil = -Infinity;
  private lastRaw: number | null = null;
  private lastStep: number | null = null;
  private fast = 0;
  private streak = 0;
  private walking = false;

  constructor(private cfg: PdrConfig['step'] = PDR.step) {}

  private stop() {
    this.lastStep = null;
    this.streak = 0;
    this.walking = false;
  }

  reset() {
    this.stop();
    this.t = null;
    this.high = false;
    this.quietUntil = -Infinity;
    this.lastRaw = null;
    this.fast = 0;
  }

  /** t:毫秒;g:合加速度,单位 g */
  feed(t: number, g: number): number {
    const c = this.cfg;
    if (this.t === null || t - this.t > c.maxGapMs || t < this.t) {
      this.reset();
      this.t = t;
      this.smooth = g;
      this.base = g;
      return 0;
    }
    const dt = t - this.t;
    this.t = t;
    this.smooth += (g - this.smooth) * gain(dt, c.smoothMs);
    if (Math.abs(g - 1) > c.shakeG) {
      this.quietUntil = t + c.shakeHoldMs;
      this.high = false;
      this.stop();
      return 0;
    }
    this.base += (g - this.base) * gain(dt, c.baselineMs);
    if (t < this.quietUntil) return 0;
    const s = this.smooth - this.base;
    if (!this.high) {
      if (s > c.peakG) {
        this.high = true;
        this.peakV = s;
        this.peakT = t;
      }
      return 0;
    }
    if (s > this.peakV) {
      this.peakV = s;
      this.peakT = t;
    }
    if (s >= c.releaseG) return 0;
    this.high = false;
    return this.peak(this.peakT);
  }

  private peak(t: number): number {
    const c = this.cfg;
    this.fast = this.lastRaw !== null && t - this.lastRaw < c.minStepMs ? this.fast + 1 : 0;
    this.lastRaw = t;
    if (this.fast >= c.fastPeaksToReset) {
      this.stop();
      return 0;
    }
    if (this.lastStep !== null) {
      const gap = t - this.lastStep;
      if (gap < c.minStepMs) return 0;
      if (gap > c.maxStepMs) this.stop();
    }
    this.lastStep = t;
    if (this.walking) return 1;
    if (++this.streak < c.confirmSteps) return 0;
    this.walking = true;
    return this.streak;
  }
}

/** 朝向互补滤波:陀螺仪负责转身时跟手,指南针负责长期不漂。输出是真北连续角(可超出 0–360)。 */
export class HeadingFilter {
  heading: number | null = null;
  private gyroT: number | null = null;

  constructor(private cfg: PdrConfig['heading'] = PDR.heading) {}

  /** w:设备系角速度 rad/s;up:设备系天顶向量(不必归一);t:毫秒 */
  gyro(t: number, w: Vec, up: Vec) {
    const prev = this.gyroT;
    this.gyroT = t;
    if (this.heading === null || prev === null || t <= prev || t - prev > this.cfg.gyroMaxGapMs) return;
    const n = Math.hypot(up.x, up.y, up.z);
    if (n < 1e-6) return;
    // 绕天顶的右手转动是俯视逆时针,而方位角顺时针增加,所以取负
    const yaw = -(w.x * up.x + w.y * up.y + w.z * up.z) / n;
    this.heading += ((yaw * 180) / Math.PI) * ((t - prev) / 1000);
  }

  /** deg:倾斜补偿后的真北朝向;t:与 gyro 同一时钟的毫秒 */
  compass(t: number, deg: number) {
    const fused = this.gyroT !== null && Math.abs(t - this.gyroT) < this.cfg.gyroStaleMs;
    this.heading = smoothAngle(this.heading, deg, fused ? this.cfg.magGainWithGyro : this.cfg.magGainAlone);
  }
}

/** 条件连续成立 badMs 才判为异常,连续不成立 okMs 才解除 */
export class Debounce {
  active = false;
  private since: number | null = null;

  constructor(private badMs: number, private okMs: number) {}

  feed(t: number, bad: boolean): boolean {
    if (bad === this.active) this.since = null;
    else {
      this.since ??= t;
      if (t - this.since >= (bad ? this.badMs : this.okMs)) {
        this.active = bad;
        this.since = null;
      }
    }
    return this.active;
  }
}

/** 为什么暂时不累加:还没读到朝向 / 手机姿态不对 / 读数异常 */
export type Hold = 'starting' | 'posture' | 'sensor';

/**
 * 把三路传感器读数串起来:喂原始读数,返回该走几步、朝哪边。
 * 传感器时间戳单位是秒(expo-sensors 两端一致);now 是 JS 时钟毫秒,只用来判断「很久没读数」。
 */
export class WalkTracker {
  private up: Vec | null = null;
  private upT: number | null = null;
  private steps: StepDetector;
  private filter: HeadingFilter;
  private posture: Debounce;
  private field: Debounce;
  private accelAt: number;
  private magAt: number;

  constructor(private os: string, now: number, private cfg: PdrConfig = PDR) {
    this.steps = new StepDetector(cfg.step);
    this.filter = new HeadingFilter(cfg.heading);
    this.posture = new Debounce(cfg.hold.postureBadMs, cfg.hold.postureOkMs);
    this.field = new Debounce(cfg.hold.fieldBadMs, cfg.hold.fieldOkMs);
    this.accelAt = now;
    this.magAt = now;
  }

  get heading(): number | null {
    return this.filter.heading;
  }

  hold(now: number): Hold | null {
    const silent = now - Math.min(this.accelAt, this.magAt) > this.cfg.hold.silentMs;
    if (silent) return 'sensor';
    if (this.posture.active) return 'posture';
    if (this.field.active) return 'sensor';
    return this.filter.heading === null ? 'starting' : null;
  }

  /** 返回这条读数带来的步数;暂停累加时恒为 0 */
  accel(now: number, a: Vec & { timestamp: number }): number {
    this.accelAt = now;
    const t = a.timestamp * 1000;
    const raw = upFromAccelerometer(a, this.os);
    if (!this.up || this.upT === null || t < this.upT) this.up = raw;
    else {
      const k = gain(t - this.upT, this.cfg.hold.gravityMs);
      this.up = { x: this.up.x + (raw.x - this.up.x) * k, y: this.up.y + (raw.y - this.up.y) * k, z: this.up.z + (raw.z - this.up.z) * k };
    }
    this.upT = t;
    const n = Math.hypot(this.up.x, this.up.y, this.up.z);
    this.posture.feed(t, n < 1e-6 || this.up.z / n < this.cfg.hold.minScreenUp);
    if (this.hold(now) !== null) {
      this.steps.reset();
      return 0;
    }
    return this.steps.feed(t, Math.hypot(a.x, a.y, a.z));
  }

  gyro(w: Vec & { timestamp: number }) {
    if (this.up) this.filter.gyro(w.timestamp * 1000, w, this.up);
  }

  mag(now: number, m: Vec & { timestamp: number }) {
    // iOS 在磁力计完成校准前会报全零
    if (!this.up || (!m.x && !m.y && !m.z)) return;
    const t = m.timestamp * 1000;
    const strength = Math.hypot(m.x, m.y, m.z);
    this.field.feed(t, strength < this.cfg.hold.fieldMinUT || strength > this.cfg.hold.fieldMaxUT);
    const deg = magneticHeading(this.up, m);
    if (deg === null) return;
    this.magAt = now;
    this.filter.compass(t, trueHeading(deg));
  }
}

// ---- 估算会话 ----

export interface Walk {
  mode: 'off' | 'running' | 'paused';
  /** 估算出的当前地图坐标;mode 为 off 时为 null */
  at: XY | null;
  /** 自上次标记 / 校准起累计走的米数 */
  walked: number;
}

export const noWalk: Walk = { mode: 'off', at: null, walked: 0 };

export type WalkAction =
  | { type: 'walkStart' }
  | { type: 'walkPause' }
  | { type: 'walkEnd' }
  | { type: 'walkSteps'; count: number; bearing: number };

export function walkReduce(w: Walk, a: WalkAction, me: { hall: HallId; x: number; y: number }, stepM = PDR.stepLengthM): Walk {
  switch (a.type) {
    case 'walkStart':
      return w.mode === 'off' ? { mode: 'running', at: { x: me.x, y: me.y }, walked: 0 } : { ...w, mode: 'running' };
    case 'walkPause':
      return w.mode === 'running' ? { ...w, mode: 'paused' } : w;
    case 'walkEnd':
      return noWalk;
    case 'walkSteps': {
      if (w.mode !== 'running' || !w.at || !(a.count > 0) || !Number.isFinite(a.bearing)) return w;
      const m = a.count * stepM;
      return { ...w, at: advance(me.hall, w.at, a.bearing, m), walked: w.walked + m };
    }
  }
}

export function needsRecalibration(w: Walk, box: { x: number; y: number; w: number; h: number }, cfg: Pick<PdrConfig, 'recalibrateM'> = PDR): boolean {
  if (!w.at) return false;
  // 累加是浮点,留一点余量
  if (w.walked >= cfg.recalibrateM - 1e-6) return true;
  return w.at.x < box.x || w.at.y < box.y || w.at.x > box.x + box.w || w.at.y > box.y + box.h;
}

// ---- 与「当前位置」流程合在一起的状态机 ----

/** me 始终是用户最后一次标记 / 校准的点(选路用它,走动中不变);走出来的估算点在 walk.at */
export interface SessionState extends NavState {
  walk: Walk;
}

export const initialSession: SessionState = { ...initialNav, walk: noWalk };

export function sessionReduce(s: SessionState, a: NavAction | WalkAction): SessionState {
  switch (a.type) {
    case 'walkPause': {
      // 校准途中 me 暂时为空,离开 Tab / 进后台时也要能暂停
      return s.walk.mode === 'running' ? { ...s, walk: { ...s.walk, mode: 'paused' } } : s;
    }
    case 'walkEnd':
      // 结束后图上的你停在估算到的位置,不跳回起点
      return s.walk.mode === 'off' ? s : { ...s, me: s.me && s.walk.at ? { hall: s.me.hall, x: Math.round(s.walk.at.x), y: Math.round(s.walk.at.y) } : s.me, walk: noWalk };
    case 'walkStart':
    case 'walkSteps': {
      if (!s.me || phaseOf(s) !== 'navigate') return s;
      const walk = walkReduce(s.walk, a, s.me);
      return walk === s.walk ? s : { ...s, walk };
    }
    case 'relocate':
      return { ...navReduce(s, a), walk: s.walk };
    case 'locate': {
      // 同馆重新标记 = 校准:估算继续,误差清零
      const keep = s.walk.mode !== 'off' && a.point.hall === s.hall;
      return { ...navReduce(s, a), walk: keep ? { mode: s.walk.mode, at: { x: a.point.x, y: a.point.y }, walked: 0 } : noWalk };
    }
    default:
      // 换馆、切换场馆、换目的地、到达:停止估算;跨馆后从新馆入口(navReduce 设的 me)重新开始
      return { ...navReduce(s, a), walk: noWalk };
  }
}
