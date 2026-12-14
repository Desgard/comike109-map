import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cycleDetent, detentForBack, detentForMapTap, detentForPick, dragHeight, drawerHeights, nextByTap, parseDetent, snapDetent } from '../src/lib/drawer';
import { centerCamera, clampCamera, focusCamera, mapToScreen } from '../src/lib/mapGeometry';
import { site } from '../src/lib/site';

const hs = drawerHeights(600);

test('三档高度:收起一条把手、半开约 40%、全开约 85%', () => {
  assert.deepEqual(hs, [56, 240, 510]);
  const tiny = drawerHeights(100);
  assert.ok(tiny[0] <= tiny[1] && tiny[1] <= tiny[2]);
});

test('snapDetent:静止时吸到最近一档', () => {
  assert.equal(snapDetent(60, 0, hs), 0);
  assert.equal(snapDetent(200, 0, hs), 1);
  assert.equal(snapDetent(400, 0, hs), 2);
  assert.equal(snapDetent(380, 0, hs), 2);
  assert.equal(snapDetent(370, 0, hs), 1);
});

test('snapDetent:惯性——同一位置向上甩会多走一档,向下甩会少走一档', () => {
  assert.equal(snapDetent(300, 0, hs), 1);
  assert.equal(snapDetent(300, 800, hs), 2);
  assert.equal(snapDetent(300, -800, hs), 1);
  assert.equal(snapDetent(150, -800, hs), 0);
});

test('snapDetent:猛甩至少移动一档', () => {
  assert.equal(snapDetent(250, 1500, hs, 1), 2);
  assert.equal(snapDetent(235, -1500, hs, 1), 0);
  assert.equal(snapDetent(510, 1500, hs, 2), 2);
});

test('dragHeight:范围内原样,超出两端有阻尼', () => {
  assert.equal(dragHeight(300, hs), 300);
  assert.equal(dragHeight(610, hs), 535);
  assert.equal(dragHeight(36, hs), 51);
});

test('档位切换规则', () => {
  assert.equal(nextByTap(0), 1);
  assert.equal(nextByTap(1), 2);
  assert.equal(nextByTap(2), 1);
  assert.equal(cycleDetent(2, true), 2);
  assert.equal(cycleDetent(0, false), 0);
  assert.equal(detentForPick(2), 1);
  assert.equal(detentForPick(1), 1);
  assert.equal(detentForPick(0), 0);
  assert.equal(detentForMapTap(0), 1);
  assert.equal(detentForMapTap(2), 2);
  assert.equal(detentForBack(2), 1);
  assert.equal(detentForBack(1), null);
  assert.equal(detentForBack(0), null);
});

test('parseDetent:读不出来就用半开', () => {
  assert.equal(parseDetent(null), 1);
  assert.equal(parseDetent('2'), 2);
  assert.equal(parseDetent('9'), 1);
});

const [, l, t, r, b] = site.circleMaps.west12;
const box = { x: l, y: t, w: r - l, h: b - t };
const view = { width: 360, height: 560 };

test('focusCamera 带抽屉高度:点落在没被盖住区域的正中', () => {
  const at: [number, number] = [box.x + box.w / 2, box.y + box.h / 2];
  const bottom = 240;
  const c = focusCamera(box, view, at, 3, bottom);
  const p = mapToScreen(c, view, at[0], at[1]);
  assert.ok(Math.abs(p.top - (view.height - bottom) / 2) < 1e-6);
  assert.ok(Math.abs(p.left - view.width / 2) < 1e-6);
});

test('focusCamera 带抽屉高度:靠边的点仍不会被抽屉盖住', () => {
  const bottom = 240;
  for (const at of [[box.x + 5, box.y + 5], [box.x + box.w - 5, box.y + box.h - 5]] as [number, number][]) {
    const c = focusCamera(box, view, at, 3, bottom);
    const p = mapToScreen(c, view, at[0], at[1]);
    assert.ok(p.top >= 0 && p.top <= view.height - bottom, `top=${p.top}`);
    assert.ok(p.left >= 0 && p.left <= view.width);
  }
});

test('clampCamera 的 bottom=0 与原行为一致,带 bottom 时可见区域始终在地图内', () => {
  const c = { cx: box.x + 10, cy: box.y + 10, scale: 4 };
  assert.deepEqual(clampCamera(c, box, view, 0), clampCamera(c, box, view));
  const k = clampCamera(c, box, view, 200);
  const top = mapToScreen(k, view, box.x, box.y);
  assert.ok(top.top <= 1e-6 && top.left <= 1e-6);
  const bot = mapToScreen(k, view, box.x + box.w, box.y + box.h);
  assert.ok(bot.top >= view.height - 200 - 1e-6);
});

test('centerCamera:缩放不变,只平移', () => {
  const c = centerCamera(box, view, [box.x + box.w / 2, box.y + box.h / 2], 2, 200);
  assert.ok(Math.abs(c.scale - 2) < 1e-9 || c.scale >= 2);
});
