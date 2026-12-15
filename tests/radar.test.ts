import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRINGS } from '../src/lib/i18n';
import { clusterPoints, dialPoint, edgeIndicator, gridPath, gridStep, parseMapStyle } from '../src/lib/radar';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≉ ${b}`);

test('风格存档:默认原版官方图,只认 radar', () => {
  assert.equal(parseMapStyle(null), 'official');
  assert.equal(parseMapStyle('whatever'), 'official');
  assert.equal(parseMapStyle('radar'), 'radar');
  assert.equal(STRINGS.zh.mapStyleOfficial, '原版官方图');
  assert.deepEqual([STRINGS.zh, STRINGS.en, STRINGS.ja, STRINGS.ko].map((s) => s.mapStyleRadar), ['多拉贡雷达图', 'Doragon Radar', 'ドラゴンマップ', '도라곤 레이더']);
  assert.doesNotMatch(JSON.stringify(STRINGS), /龙珠|ドラゴンボール|Dragon Ball|드래곤볼/i);
});

test('方格:任何缩放下边长都在可读区间,翻倍缩放边长不变', () => {
  for (const s of [0.05, 0.37, 1, 1.9, 7.3, 40]) {
    const step = gridStep(s, 30);
    assert.ok(step >= 30 && step < 60, `${s} -> ${step}`);
    close(gridStep(s * 2, 30), step);
  }
  assert.equal(gridStep(0), 30);
});

test('方格:线跟着地图原点平移,原点为负也从视野内第一条画起', () => {
  assert.equal(gridPath(100, 50, 40, 10, 0), 'M10 0V50M50 0V50M90 0V50M0 0H100M0 40H100');
  assert.equal(gridPath(100, 50, 40, -30, -30), 'M10 0V50M50 0V50M90 0V50M0 10H100M0 50H100');
});

test('合并:近的并成一簇,远的分开,先来的做锚点', () => {
  const p = (left: number, top: number, item: string) => ({ left, top, item });
  const out = clusterPoints([p(0, 0, 'a'), p(10, 0, 'b'), p(100, 0, 'c'), p(95, 8, 'd'), p(50, 0, 'e')], 26);
  assert.deepEqual(out.map((c) => c.items), [['a', 'b'], ['c', 'd'], ['e']]);
  assert.deepEqual([out[0].left, out[0].top], [0, 0]);
  for (const a of out) for (const b of out) if (a !== b) assert.ok(Math.hypot(a.left - b.left, a.top - b.top) >= 26);
});

test('边缘指示:视野内不显示,视野外贴边并指向目标', () => {
  assert.equal(edgeIndicator(50, 50, 200, 400), null);
  const up = edgeIndicator(100, -500, 200, 400, 20)!;
  close(up.left, 100);
  close(up.top, 20);
  close(up.angle, 0);
  const right = edgeIndicator(900, 200, 200, 400, 20)!;
  close(right.left, 180);
  close(right.top, 200);
  close(right.angle, 90);
  const corner = edgeIndicator(-500, 900, 200, 400, 20)!;
  close(corner.left, 20);
  assert.ok(corner.top > 200 && corner.top <= 380);
  assert.ok(corner.angle > 180 && corner.angle < 270);
});

test('表盘:前方朝上、按量程缩放、超出收到盘边', () => {
  const me = { x: 10, y: 10 };
  let p = dialPoint(me, { x: 10, y: -10 }, 0, 40, 100);
  close(p.x, 0);
  close(p.y, -50);
  assert.equal(p.outside, false);
  // 面朝东时,东边的点出现在正上方
  p = dialPoint(me, { x: 30, y: 10 }, 90, 40, 100);
  close(p.x, 0);
  close(p.y, -50);
  // 连续角(超过 360)同样成立
  p = dialPoint(me, { x: 30, y: 10 }, 450, 40, 100);
  close(p.y, -50);
  p = dialPoint(me, { x: 10, y: 500 }, 0, 40, 100);
  close(p.y, 88);
  assert.equal(p.outside, true);
});
