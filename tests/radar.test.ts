import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRINGS } from '../src/lib/i18n';
import { dialPoint, gridPath, gridStep, parseMapStyle } from '../src/lib/radar';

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
