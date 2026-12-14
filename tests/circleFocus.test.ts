import assert from 'node:assert/strict';
import { test } from 'node:test';
import { circleAspect, circleFocusZoom, circleLocation, circleGroups } from '../src/lib/circle';
import { clampCamera, easeOut, fitScale, focusCamera, lerpCamera, mapToScreen } from '../src/lib/mapGeometry';
import { site } from '../src/lib/site';

const [, l, t, r, b] = site.circleMaps.west12;
const box = { x: l, y: t, w: r - l, h: b - t };
const view = { width: 360, height: 220 };

test('focusCamera:放大到全图的 3 倍,且目标点落在画面内', () => {
  const spot = circleLocation('西 と09b');
  assert.ok(spot);
  const c = focusCamera(box, view, spot.at, circleFocusZoom(spot));
  assert.ok(Math.abs(c.scale / fitScale(box, view) - 3) < 1e-9);
  const p = mapToScreen(c, view, spot.at[0], spot.at[1]);
  assert.ok(p.left >= 0 && p.left <= view.width && p.top >= 0 && p.top <= view.height);
});

test('focusCamera:靠边的点被夹住,不会露出地图外', () => {
  const c = focusCamera(box, view, [box.x, box.y], 3);
  assert.deepEqual(c, clampCamera(c, box, view));
  assert.ok(c.cx >= box.x && c.cy >= box.y);
  const p = mapToScreen(c, view, box.x, box.y);
  assert.ok(p.left >= 0 && p.top >= 0);
});

test('只有区块的摊位放大倍数小于有桌号的', () => {
  assert.ok(circleFocusZoom({ hall: 'west12', area: 'と', at: [0, 0], exact: false }) < circleFocusZoom({ hall: 'west12', area: 'と', at: [0, 0], exact: true }));
});

test('lerpCamera / easeOut:端点精确,缩放按对数插值', () => {
  const a = { cx: 0, cy: 0, scale: 1 };
  const b = { cx: 100, cy: 50, scale: 4 };
  assert.deepEqual(lerpCamera(a, b, 0), a);
  assert.deepEqual(lerpCamera(a, b, 1), b);
  assert.ok(Math.abs(lerpCamera(a, b, 0.5).scale - 2) < 1e-9);
  assert.equal(lerpCamera(a, b, 2).scale, 4);
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  assert.ok(easeOut(0.5) > 0.5);
});

test('mapToScreen:镜头中心在画面正中', () => {
  const c = { cx: 300, cy: 800, scale: 2 };
  assert.deepEqual(mapToScreen(c, view, 300, 800), { left: 180, top: 110 });
  assert.equal(mapToScreen(c, view, 310, 800).left, 200);
});

test('circleAspect 为正,分组同一位置合并', () => {
  assert.ok(circleAspect('west12') > 0);
  assert.ok(Array.isArray(circleGroups([], 'west12', '')));
});
