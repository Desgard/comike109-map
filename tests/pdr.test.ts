import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDR } from '../src/data/pdrConfig';
import { ALL_HALLS } from '../src/lib/lookup';
import { angleDiff, bearingBetween, distanceBetween, norm360, planHops, type Target, trueHeading } from '../src/lib/nav';
import {
  advance, Debounce, HeadingFilter, initialSession, needsRecalibration, noWalk, type SessionState, sessionReduce, StepDetector, type Walk, WalkTracker, walkReduce,
} from '../src/lib/pdr';

const close = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

/** 以 50 Hz 喂一段合成的合加速度波形,返回记到的步数 */
function run(seconds: number, g: (s: number) => number, d = new StepDetector(), startMs = 0) {
  let n = 0;
  for (let ms = 0; ms < seconds * 1000; ms += 20) n += d.feed(startMs + ms, g(ms / 1000));
  return n;
}
const walkWave = (hz: number, amp: number) => (s: number) => 1 + amp * Math.sin(2 * Math.PI * hz * s);
// 固定种子的噪声
function noise(amp: number) {
  let seed = 7;
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return 1 + amp * ((seed / 0x7fffffff) * 2 - 1);
  };
}

test('步伐检测:慢、中、快的正常步行都能数到,误差在两步内', () => {
  for (const [hz, amp] of [[1.4, 0.2], [1.8, 0.25], [2.3, 0.35]]) {
    const n = run(20, walkWave(hz, amp));
    assert.ok(Math.abs(n - hz * 20) <= 2, `${hz} Hz → ${n}`);
  }
});

test('步伐检测:带噪声的步行', () => {
  const r = noise(0.03);
  const n = run(20, (s) => walkWave(1.8, 0.25)(s) + r() - 1);
  assert.ok(Math.abs(n - 36) <= 3, String(n));
});

test('步伐检测:静止和手持微颤不记', () => {
  assert.equal(run(30, () => 1), 0);
  assert.equal(run(30, noise(0.04)), 0);
  assert.equal(run(30, walkWave(1.8, 0.04)), 0);
  assert.equal(run(30, () => 1.03), 0, '传感器零偏');
});

test('步伐检测:快速抖手机、大力甩动不记', () => {
  assert.equal(run(20, walkWave(4.2, 0.6)), 0);
  assert.equal(run(20, walkWave(5, 0.7)), 0);
  assert.equal(run(20, walkWave(1.8, 1.4)), 0);
});

test('步伐检测:排队时隔几秒挪一两步不记', () => {
  const shuffle = (s: number) => (s % 5 < 1.1 ? walkWave(1.8, 0.25)(s % 5) : 1);
  assert.equal(run(60, shuffle), 0);
});

test('步伐检测:要连续几步才确认,确认时补记;停下再走要重新确认', () => {
  const d = new StepDetector();
  const counts: number[] = [];
  for (let ms = 0; ms < 6000; ms += 20) {
    const k = d.feed(ms, walkWave(1.8, 0.25)(ms / 1000));
    if (k) counts.push(k);
  }
  assert.equal(counts[0], PDR.step.confirmSteps);
  assert.ok(counts.slice(1).every((k) => k === 1));
  assert.equal(run(3, () => 1, d, 6000), 0);
  assert.equal(run(1.1, walkWave(1.8, 0.25), d, 9000), 0);
});

test('步伐检测:读数中断后从头开始', () => {
  const d = new StepDetector();
  assert.ok(run(5, walkWave(1.8, 0.25), d) > 0);
  assert.equal(run(1.1, walkWave(1.8, 0.25), d, 60_000), 0);
});

test('坐标换算:advance 与方位角 / 距离互逆,所有馆、所有真北角、含 0/360', () => {
  const o = { x: 200, y: 300 };
  for (const hall of ALL_HALLS) for (const b of [0, 0.5, 45, 90, 146.5, 180, 270, 326.5, 359.5]) {
    const p = advance(hall, o, b, 12);
    close(distanceBetween(hall, o, p), 12);
    close(angleDiff(bearingBetween(hall, o, p)!, b), 0);
  }
});

test('坐标换算:真北角决定往地图哪边走', () => {
  const o = { x: 100, y: 100 };
  // 东1 的图上方是 146.5°
  let p = advance('e1', o, 146.5, 2.2);
  close(p.x, 100);
  close(p.y, 100 - 2.2 / 0.235);
  p = advance('e1', o, 236.5, 2.2);
  close(p.x, 110);
  close(p.y, 100);
  // 东7 转了 180°:同一个方向在它的图上是往下
  assert.ok(advance('e7', o, 146.5, 2).y > 100);
});

test('坐标换算:连续角(小于 0 或大于 360)与归一后结果相同', () => {
  const o = { x: 0, y: 0 };
  for (const b of [-10, 370, 725, -355]) {
    const p = advance('s1', o, b, 5);
    const q = advance('s1', o, norm360(b), 5);
    close(p.x, q.x, 1e-6);
    close(p.y, q.y, 1e-6);
  }
});

test('航位累加:按步长累加,绕一圈回到原点', () => {
  const me = { hall: 'e1' as const, x: 200, y: 200 };
  let w = walkReduce(noWalk, { type: 'walkStart' }, me);
  for (const bearing of [0, 90, 180, 270]) w = walkReduce(w, { type: 'walkSteps', count: 10, bearing }, me);
  close(w.walked, 24);
  close(w.at!.x, 200);
  close(w.at!.y, 200);
  w = walkReduce(w, { type: 'walkSteps', count: 1, bearing: 146.5 }, me);
  close(distanceBetween('e1', me, w.at!), 0.6);
});

test('互补滤波:陀螺仪让转身跟手,符号为俯视顺时针增加', () => {
  const f = new HeadingFilter();
  f.compass(0, 0);
  const up = { x: 0, y: 0, z: 1 };
  // 右转 90°:绕天顶顺时针,角速度为负
  for (let t = 0; t <= 1000; t += 20) f.gyro(t, { x: 0, y: 0, z: -Math.PI / 2 }, up);
  close(f.heading!, 90, 0.5);
  f.compass(1000, 90);
  close(f.heading!, 90, 0.5);
});

test('互补滤波:倾着拿也按绕天顶的分量积分;读数断档不积分', () => {
  const f = new HeadingFilter();
  f.compass(0, 10);
  const up = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
  const w = { x: 0, y: (Math.PI / 4) * up.y, z: (Math.PI / 4) * up.z };
  for (let t = 0; t <= 1000; t += 20) f.gyro(t, w, up);
  close(f.heading!, -35, 0.5);
  f.gyro(5000, w, up);
  close(f.heading!, -35, 0.5);
});

test('互补滤波:0/360 环绕走短边;没有陀螺仪时指南针权重更大', () => {
  const f = new HeadingFilter();
  f.compass(0, 355);
  f.compass(80, 15);
  close(f.heading!, 355 + 20 * PDR.heading.magGainAlone);
  const g = new HeadingFilter();
  g.compass(0, 5);
  g.gyro(70, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  g.compass(80, 345);
  close(g.heading!, 5 - 20 * PDR.heading.magGainWithGyro);
});

test('阈值:Debounce 要持续够久才翻转,中断就重新计时', () => {
  const d = new Debounce(800, 500);
  assert.equal(d.feed(0, true), false);
  assert.equal(d.feed(799, true), false);
  assert.equal(d.feed(800, true), true);
  assert.equal(d.feed(900, false), true);
  assert.equal(d.feed(1200, true), true);
  assert.equal(d.feed(1300, false), true);
  assert.equal(d.feed(1800, false), false);
});

/** 用 Android 符号约定(静止平放 z=+1)喂 WalkTracker */
function track(seconds: number, pose: { x: number; y: number; z: number }, field = { x: 0, y: 30, z: -35 }, t = new WalkTracker('android', 0), fromMs = 0) {
  let steps = 0;
  for (let ms = fromMs; ms < fromMs + seconds * 1000; ms += 20) {
    if (ms % 80 === 0) t.mag(ms, { ...field, timestamp: ms / 1000 });
    const k = walkWave(1.8, 0.25)(ms / 1000);
    steps += t.accel(ms, { x: pose.x * k, y: pose.y * k, z: pose.z * k, timestamp: ms / 1000 });
  }
  return { steps, t, end: fromMs + seconds * 1000 };
}

test('传感器串联:端平走路记步,朝向是加了磁偏角的真北', () => {
  const r = track(10, { x: 0, y: 0, z: 1 });
  assert.ok(r.steps >= 15, String(r.steps));
  assert.equal(r.t.hold(r.end), null);
  close(angleDiff(r.t.heading!, trueHeading(0)), 0, 0.5);
});

test('传感器串联:iOS 符号(平放 z=−1)同样记步', () => {
  const r = track(10, { x: 0, y: 0, z: -1 }, { x: 0, y: 30, z: -35 }, new WalkTracker('ios', 0));
  assert.ok(r.steps >= 15, String(r.steps));
});

test('传感器串联:倒扣、竖直揣兜时不记,端平后恢复', () => {
  for (const pose of [{ x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }]) {
    const t = new WalkTracker('android', 0);
    const warm = track(1, pose, undefined, t);
    const bad = track(10, pose, undefined, t, warm.end);
    assert.equal(bad.steps, 0, JSON.stringify(pose));
    assert.equal(t.hold(bad.end), 'posture');
    const ok = track(10, { x: 0, y: 0, z: 1 }, undefined, t, bad.end);
    assert.ok(ok.steps > 8, String(ok.steps));
    assert.equal(t.hold(ok.end), null);
  }
});

test('传感器串联:磁场长期异常暂停累加,短暂异常不暂停', () => {
  const flat = { x: 0, y: 0, z: 1 };
  const brief = track(3, flat, { x: 0, y: 150, z: -150 });
  assert.equal(brief.t.hold(brief.end), null);
  const long = track(8, flat, { x: 0, y: 150, z: -150 });
  assert.equal(long.t.hold(long.end), 'sensor');
  const after = track(5, flat, { x: 0, y: 150, z: -150 }, long.t, long.end);
  assert.equal(after.steps, 0);
});

test('传感器串联:还没有朝向时不记步;读数停了报异常;iOS 全零磁场被忽略', () => {
  const t = new WalkTracker('android', 0);
  t.mag(0, { x: 0, y: 0, z: 0, timestamp: 0 });
  assert.equal(t.accel(0, { x: 0, y: 0, z: 1, timestamp: 0 }), 0);
  t.mag(20, { x: 0, y: 0, z: 0, timestamp: 0.02 });
  assert.equal(t.heading, null);
  assert.equal(t.hold(100), 'starting');
  assert.equal(t.hold(PDR.hold.silentMs + 1), 'sensor');
});

const dest: Target = { key: 'cell/x', code: 'x', name: '', point: { hall: 'e1', x: 300, y: 300 }, precision: 'exact' };
function ready(): SessionState {
  let s = sessionReduce(initialSession, { type: 'dest', target: dest });
  s = sessionReduce(s, { type: 'hall', hall: 'e1' });
  return sessionReduce(s, { type: 'locate', point: { hall: 'e1', x: 100, y: 100 } });
}
const walked = () => sessionReduce(sessionReduce(ready(), { type: 'walkStart' }), { type: 'walkSteps', count: 10, bearing: 326.5 });

test('状态机:没点「开始前往」时步数不计;没有目的地不能开始', () => {
  const s = ready();
  assert.equal(sessionReduce(s, { type: 'walkSteps', count: 5, bearing: 0 }), s);
  assert.equal(sessionReduce(initialSession, { type: 'walkStart' }), initialSession);
  const idle = sessionReduce(s, { type: 'clearDest' });
  assert.equal(sessionReduce(idle, { type: 'walkStart' }), idle);
});

test('状态机:走动只改估算点,标记点不变;暂停不累加,继续接着算', () => {
  let s = walked();
  assert.deepEqual(s.me, { hall: 'e1', x: 100, y: 100 });
  close(s.walk.walked, 6);
  assert.ok(s.walk.at!.y > 120);
  s = sessionReduce(s, { type: 'walkPause' });
  assert.equal(sessionReduce(s, { type: 'walkSteps', count: 5, bearing: 0 }), s);
  s = sessionReduce(sessionReduce(s, { type: 'walkStart' }), { type: 'walkSteps', count: 5, bearing: 326.5 });
  close(s.walk.walked, 9);
});

test('状态机:静止(没有步数)时估算点不变', () => {
  const s = walked();
  assert.equal(sessionReduce(s, { type: 'walkSteps', count: 0, bearing: 0 }), s);
  assert.equal(sessionReduce(s, { type: 'walkSteps', count: 2, bearing: NaN }), s);
});

test('状态机:重新标记 = 校准,误差清零且继续估算;校准途中也能被暂停', () => {
  let s = sessionReduce(walked(), { type: 'relocate' });
  assert.equal(s.walk.mode, 'running');
  assert.equal(sessionReduce(s, { type: 'walkSteps', count: 5, bearing: 0 }), s, '校准页上不累加');
  assert.equal(sessionReduce(s, { type: 'walkPause' }).walk.mode, 'paused');
  s = sessionReduce(s, { type: 'locate', point: { hall: 'e1', x: 250, y: 260 } });
  assert.deepEqual(s.walk, { mode: 'running', at: { x: 250, y: 260 }, walked: 0 });
  const other = sessionReduce(sessionReduce(walked(), { type: 'relocate' }), { type: 'locate', point: { hall: 'w1', x: 5, y: 5 } });
  assert.deepEqual(other.walk, noWalk);
});

test('状态机:结束估算后停在估算点', () => {
  const before = walked();
  const s = sessionReduce(before, { type: 'walkEnd' });
  assert.deepEqual(s.walk, noWalk);
  assert.deepEqual(s.me, { hall: 'e1', x: Math.round(before.walk.at!.x), y: Math.round(before.walk.at!.y) });
});

test('状态机:切换场馆停止估算,再开始时从新馆入口起算', () => {
  let s = walked();
  const [hop] = planHops(s.me!, 'w1')!;
  s = sessionReduce({ ...s, dest: { ...dest, point: { hall: 'w1', x: 1, y: 1 } } }, { type: 'switchHall', hop });
  assert.deepEqual(s.walk, noWalk);
  s = sessionReduce(s, { type: 'walkStart' });
  assert.deepEqual(s.walk, { mode: 'running', at: hop.entry, walked: 0 });
});

test('状态机:换目的地、结束导航、到达、换场馆都停止估算', () => {
  for (const a of [{ type: 'clearDest' }, { type: 'dest', target: dest }, { type: 'arrive' }, { type: 'chooseHall' }, { type: 'hall', hall: 's1' }] as const) {
    assert.deepEqual(sessionReduce(walked(), a).walk, noWalk, a.type);
  }
});

test('阈值:走够 55 米或跑出馆范围才提示校准', () => {
  const box = { x: 0, y: 0, w: 400, h: 400 };
  const w = (walkedM: number, x: number, y: number): Walk => ({ mode: 'running', at: { x, y }, walked: walkedM });
  assert.equal(needsRecalibration(noWalk, box), false);
  assert.equal(needsRecalibration(w(54, 200, 200), box), false);
  assert.equal(needsRecalibration(w(PDR.recalibrateM, 200, 200), box), true);
  for (const [x, y] of [[-1, 200], [401, 200], [200, -1], [200, 401]]) assert.equal(needsRecalibration(w(5, x, y), box), true);
  assert.ok(PDR.recalibrateM >= 50 && PDR.recalibrateM <= 60);
});
