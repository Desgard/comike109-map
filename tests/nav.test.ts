import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { CALIBRATION, LINKS } from '../src/data/navCalibration';
import { ALL_HALLS, type HallId, loadDirectory, loadLookup } from '../src/lib/lookup';
import { buildPlaces, parseDataset } from '../src/lib/model';
import {
  angleDiff, arrowAngle, bearingBetween, blockTargets, compass8, distanceBetween, distanceLabel, initialNav, levelChange, magneticHeading, type NavState,
  navReduce, norm360, northUpMatrix, phaseOf, placeTarget, planHops, searchTargets, smoothAngle, type Target, toNorthUp, trueHeading, turnOf, upFromAccelerometer,
} from '../src/lib/nav';
import { gateBy } from '../src/lib/route';
import type { Place } from '../src/lib/types';

const places = buildPlaces(parseDataset(snapshot).events);
const { cells, grid } = loadLookup();
const src = { cells, directory: loadDirectory('29'), day: '29', places, placeName: (p: Place) => p.name };
const close = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('角度:归一、最短差、0/360 环绕', () => {
  assert.equal(norm360(-10), 350);
  assert.equal(norm360(720), 0);
  assert.equal(angleDiff(350, 10), 20);
  assert.equal(angleDiff(10, 350), -20);
  assert.equal(angleDiff(0, 180), 180);
  assert.equal(arrowAngle(10, 350), 20);
  assert.equal(arrowAngle(350, 10), 340);
});

test('平滑:跨 0/360 走短边,结果是连续角', () => {
  assert.equal(smoothAngle(null, 42, 0.3), 42);
  close(smoothAngle(350, 10, 0.5), 360);
  close(smoothAngle(10, 350, 0.5), 0);
  close(smoothAngle(725, 25, 0.5), 735);
  let a: number | null = 340;
  for (const next of [350, 0, 10, 20, 30]) {
    const b: number = smoothAngle(a, next, 1);
    assert.ok(Math.abs(b - a!) <= 10.001, '不应出现整圈跳变');
    a = b;
  }
  close(a!, 390);
});

test('左右前后与八方位', () => {
  assert.deepEqual([0, 29, 331, 90, 149, 180, 270].map(turnOf), ['ahead', 'ahead', 'ahead', 'right', 'right', 'behind', 'left']);
  assert.deepEqual([0, 44, 90, 135, 180, 225, 270, 315, 359].map(compass8), ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']);
});

test('磁北朝向:平放和竖举时四个方向都对', () => {
  // 世界系(东, 北, 上)里的磁场:指北并向下倾
  const field = [0, 30, -35];
  for (const h of [0, 45, 90, 180, 270, 315]) {
    const r = (h * Math.PI) / 180;
    const fwd = [Math.sin(r), Math.cos(r), 0];
    const right = [Math.cos(r), -Math.sin(r), 0];
    const up = [0, 0, 1];
    const d = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // 设备轴 x/y/z 在世界系里的方向
    const poses = [
      [right, fwd, up], // 平放,机顶朝前
      [right, up, fwd.map((v) => -v)], // 竖举,屏幕朝自己
    ];
    for (const [x, y, z] of poses) {
      const got = magneticHeading({ x: d(x, up), y: d(y, up), z: d(z, up) }, { x: d(x, field), y: d(y, field), z: d(z, field) });
      close(angleDiff(got!, h), 0, 0.01);
    }
  }
  assert.equal(magneticHeading({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), null);
  assert.equal(magneticHeading({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -40 }), null);
});

test('加速度计符号与磁偏角', () => {
  assert.deepEqual(upFromAccelerometer({ x: 0, y: 0, z: -1 }, 'ios'), { x: -0, y: -0, z: 1 });
  assert.deepEqual(upFromAccelerometer({ x: 0, y: 0, z: 1 }, 'android'), { x: 0, y: 0, z: 1 });
  close(trueHeading(0), 352.2);
});

test('方位角:加上「地图上方」的真北角度', () => {
  const o = { x: 100, y: 100 };
  close(bearingBetween('e1', o, { x: 100, y: 0 })!, 146.5);
  close(bearingBetween('e1', o, { x: 200, y: 100 })!, 236.5);
  close(bearingBetween('e1', o, { x: 100, y: 200 })!, 326.5);
  close(bearingBetween('e7', o, { x: 100, y: 0 })!, 326.5);
  assert.equal(bearingBetween('e1', o, o), null);
});

test('距离:按两轴比例换算,显示时取整或给区间', () => {
  close(distanceBetween('e1', { x: 0, y: 0 }, { x: 100, y: 0 }), 22);
  close(distanceBetween('e1', { x: 0, y: 0 }, { x: 0, y: 100 }), 23.5);
  assert.deepEqual(distanceLabel('e1', 6), { kind: 'near', m: 10 });
  assert.deepEqual(distanceLabel('e1', 43), { kind: 'about', m: 45 });
  assert.deepEqual(distanceLabel('e1', 127), { kind: 'about', m: 130 });
  assert.deepEqual(distanceLabel('w', 100), { kind: 'range', from: 60, to: 140 });
  assert.deepEqual(distanceLabel('w', 12), { kind: 'near', m: 20 });
});

test('北朝上变换:地图上方旋到它的真北角度,SVG 矩阵与之一致', () => {
  for (const hall of ALL_HALLS) {
    const p = { x: 37, y: 91 };
    const [a, b, c, d] = northUpMatrix(hall).slice(7, -1).split(' ').map(Number);
    const q = toNorthUp(hall, p);
    close(a * p.x + c * p.y, q.x);
    close(b * p.x + d * p.y, q.y);
    const o = toNorthUp(hall, { x: 0, y: 0 });
    const top = toNorthUp(hall, { x: 0, y: -10 });
    close(angleDiff((Math.atan2(top.x - o.x, o.y - top.y) * 180) / Math.PI, CALIBRATION[hall].up), 0);
  }
});

test('连通表:门编号存在且属于所写的馆,估计点在图内', () => {
  for (const link of LINKS) {
    for (const end of [link.a, link.b]) {
      if (end.gate) assert.equal(gateBy(end.gate)?.hall, end.hall, end.gate);
      else {
        const [w, h] = grid[end.hall];
        assert.ok(end.at![0] >= 0 && end.at![0] <= w && end.at![1] >= 0 && end.at![1] <= h);
      }
    }
  }
});

test('跨馆:任意两馆都连通,路径首尾相接', () => {
  for (const a of ALL_HALLS) for (const b of ALL_HALLS) {
    const hops = planHops({ hall: a, x: 200, y: 200 }, b);
    assert.ok(hops, `${a} → ${b}`);
    let at: HallId = a;
    for (const h of hops!) {
      assert.equal(h.from, at);
      at = h.to;
    }
    assert.equal(at, b);
  }
});

test('跨馆:同馆零跳、相邻一跳、东→企业多跳、不连通返回 null', () => {
  assert.deepEqual(planHops({ hall: 'e1', x: 0, y: 0 }, 'e1'), []);
  assert.deepEqual(planHops({ hall: 'w1', x: 200, y: 400 }, 'w2')!.map((h) => h.kind), ['atrium']);
  const far = planHops({ hall: 'e3', x: 200, y: 200 }, 'w')!;
  assert.deepEqual(far.map((h) => h.to), ['e1', 'w1', 'w']);
  assert.equal(far[0].exitGate, 'G01');
  assert.deepEqual(planHops({ hall: 's', x: 300, y: 500 }, 'e7')!.map((h) => h.to).slice(-2), ['e3', 'e7']);
  assert.equal(planHops({ hall: 'e1', x: 0, y: 0 }, 'w', []), null);
});

test('楼层变化', () => {
  assert.equal(levelChange({ from: 'w1', to: 'w' }), 'up');
  assert.equal(levelChange({ from: 's', to: 's2' }), 'down');
  assert.equal(levelChange({ from: 'w', to: 's' }), 'same');
});

test('号码解析:带馆名与 a/b 的桌号', () => {
  const v = cells.find((c) => c.booth === 'V04')!;
  for (const raw of ['東V04a', '东 V04', 'Ｖ０４ab', 'V04b']) {
    const [first] = searchTargets(raw, src, null);
    assert.equal(first?.key, 'cell/V04', raw);
    assert.deepEqual(first.point, { hall: 'e7', x: v.x, y: v.y });
    assert.equal(first.precision, 'exact');
  }
});

test('号码解析:未输完的桌号给联想,补了零的不扩展', () => {
  const loose = searchTargets('ア1', src, null).map((t) => t.code);
  assert.equal(loose[0], 'ア01');
  assert.ok(loose.includes('ア12'));
  assert.deepEqual(searchTargets('ア01', src, null).map((t) => t.code), ['ア01']);
});

test('号码解析:单个区块字按馆给出区块目的地', () => {
  const rows = searchTargets('ア', src, 'e2');
  assert.deepEqual(rows.map((t) => t.point!.hall).sort(), ['e1', 'e2', 'e3']);
  assert.equal(rows[0].point!.hall, 'e2');
  assert.ok(rows.every((t) => t.precision === 'block'));
  assert.equal(blockTargets(cells, '不存在').length, 0);
});

test('号码解析:企业展台号精确与前缀', () => {
  const [exact] = searchTargets('1161', src, null);
  assert.equal(exact.key, 'corp/1161');
  assert.equal(exact.point!.hall, 'w');
  assert.ok(searchTargets('11', src, null).length > 3);
  assert.deepEqual(searchTargets('   ', src, null), []);
});

test('名称解析:社团名与 Coser 名', () => {
  const circle = searchTargets('NEMOGA', src, null);
  assert.ok(circle.some((t) => t.key === 'cell/ア01'));
  const place = places.find((p) => p.kind === 'corp' && p.booth === '1151')!;
  const coser = place.entries.find((e) => e.state === 'confirmed' && !e.id.startsWith('mapxy') && !e.id.startsWith('perks') && !e.id.startsWith('catalog'));
  if (coser) assert.ok(searchTargets(coser.coser, src, null, 100).some((t) => t.point), coser.coser);
});

test('展台记录:桌号精确、只有区块、完全无坐标', () => {
  const make = (kind: Place['kind'], booth: string): Place => ({ id: 'x', hall: kind === 'circle' ? 'circle' : 'west4', booth, name: 'n', original: '', kind, entries: [] });
  assert.equal(placeTarget(make('circle', '西1 め13ab'), cells, 'n').precision, 'exact');
  const block = placeTarget(make('circle', '西1 め'), cells, 'n');
  assert.equal(block.precision, 'block');
  assert.equal(block.point!.hall, 'w1');
  assert.equal(placeTarget(make('circle', '南 s ブロック'), cells, 'n').point!.hall, 's1');
  assert.equal(placeTarget(make('circle', ''), cells, 'n').precision, 'none');
  assert.equal(placeTarget(make('circle', '東7'), cells, 'n').point, null);
  assert.equal(placeTarget(make('area', ''), cells, 'n').point, null);
  assert.equal(placeTarget(make('corp', '99999'), cells, 'n').point, null);
});

test('流程:带目的地进来也要先选馆、标位置;跨馆切换;到达', () => {
  const dest: Target = { key: 'corp/1161', code: '1161', name: '', point: { hall: 'w', x: 1, y: 2 }, precision: 'exact' };
  let s: NavState = navReduce(initialNav, { type: 'dest', target: dest });
  assert.equal(phaseOf(s), 'hall');
  s = navReduce(s, { type: 'hall', hall: 'w1' });
  assert.equal(phaseOf(s), 'locate');
  s = navReduce(s, { type: 'locate', point: { hall: 'w1', x: 100, y: 100 } });
  assert.equal(phaseOf(s), 'navigate');
  const [hop] = planHops(s.me!, 'w')!;
  s = navReduce(s, { type: 'switchHall', hop });
  assert.equal(s.hall, 'w');
  assert.deepEqual(s.me, { hall: 'w', ...hop.entry });
  s = navReduce(s, { type: 'arrive' });
  assert.equal(phaseOf(s), 'arrived');
  assert.deepEqual(s.me, dest.point);
  s = navReduce(s, { type: 'relocate' });
  assert.equal(phaseOf(s), 'locate');
  assert.equal(phaseOf(navReduce(initialNav, { type: 'dest', target: { ...dest, point: null, precision: 'none' } })), 'unreachable');
});
