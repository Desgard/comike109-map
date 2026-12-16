import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampZoom, MAX_ZOOM, NO_ZOOM, panZoom, pinchZoom } from '../src/lib/zoom';

const view = { width: 400, height: 800 };
const square = { width: 1000, height: 1000 };

test('倍率限制在 1 到上限之间', () => {
  assert.equal(pinchZoom(NO_ZOOM, 0.2, 200, 400, view, square).scale, 1);
  assert.equal(pinchZoom(NO_ZOOM, 100, 200, 400, view, square).scale, MAX_ZOOM);
});

test('以焦点为中心放大,焦点下的点不动', () => {
  const z = pinchZoom(NO_ZOOM, 3, 300, 400, view, square);
  // 焦点在中心右侧 100:放大前后它对应的图上位置相同
  assert.equal((100 - z.x) / z.scale, 100);
  assert.equal(z.y, 0);
});

test('原始大小时拖不动;放大后只能拖到图片边缘', () => {
  assert.deepEqual(panZoom(NO_ZOOM, 120, -90, view, square), NO_ZOOM);
  const z = panZoom({ scale: 3, x: 0, y: 0 }, 9999, -9999, view, square);
  assert.deepEqual(z, { scale: 3, x: 400, y: -200 });
});

test('图比视口矮的方向保持居中,直到放大到超出视口', () => {
  assert.equal(panZoom({ scale: 2, x: 0, y: 0 }, 0, 300, view, square).y, 0);
  assert.equal(panZoom({ scale: 3, x: 0, y: 0 }, 0, 300, view, square).y, 200);
});

test('缩回原始大小时位移归零', () => {
  assert.deepEqual(pinchZoom({ scale: 3, x: 400, y: -200 }, 0.1, 10, 10, view, square), NO_ZOOM);
});

test('图片尺寸未知时按铺满视口限制', () => {
  assert.deepEqual(clampZoom({ scale: 2, x: 999, y: 999 }, view, null), { scale: 2, x: 200, y: 400 });
});
