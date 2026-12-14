import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIR, CAT_W, CAT_X, crashTime, distanceAt, distanceCurve, heightAt, hits, JUMP, KINDS, makeCourse, MAX_TIME, speedAt, tapStreak } from '../src/lib/catRun';

test('速度逐渐加快并封顶,路程连续', () => {
  assert.ok(speedAt(10) > speedAt(0));
  assert.equal(speedAt(500), speedAt(MAX_TIME));
  for (let t = 0; t < 80; t += 0.5) assert.ok(distanceAt(t + 0.5) > distanceAt(t));
  const { input, output } = distanceCurve();
  assert.ok(input.every((v, i) => !i || v > input[i - 1]));
  assert.equal(output.at(-1), distanceAt(MAX_TIME));
});

test('起跳是一条抛物线', () => {
  assert.equal(heightAt(-1), 0);
  assert.equal(heightAt(AIR / 2), JUMP);
  assert.equal(heightAt(AIR), 0);
});

test('撞上与跳过', () => {
  const course = [{ x: 600, kind: 'bag' as const }];
  // 障碍走到小猫身下的时刻
  let t = 0;
  while (600 - distanceAt(t) > CAT_X + CAT_W / 2 - KINDS.bag.w / 2) t += 0.001;
  assert.equal(hits(t, -Infinity, course), true);
  assert.equal(hits(t, t - AIR / 2, course), false);
  assert.equal(hits(0, -Infinity, course), false);
  // 一帧跨过整个障碍也能查到
  assert.ok(crashTime(0, t + 2, -Infinity, course)! < t);
  assert.equal(crashTime(0, t - 1, -Infinity, course), undefined);
});

test('整条跑道都跳得过去:每个障碍单独起跳,落地后才到下一个的起跳点', () => {
  let seed = 7;
  const course = makeCourse(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  assert.ok(course.length > 100);
  let t = 0;
  let jumped = -Infinity;
  let next = 0;
  while (next < course.length && t < MAX_TIME) {
    const ahead = course[next].x - distanceAt(t) - (CAT_X + CAT_W);
    if (ahead <= speedAt(t) * 0.05 && t - jumped >= AIR) {
      jumped = t;
      next++;
    }
    assert.equal(hits(t, jumped, course.slice(Math.max(0, next - 2), next + 1)), false, `t=${t}`);
    t += 1 / 60;
  }
});

test('1.5 秒内才算连续点击', () => {
  let s = { count: 0, at: -Infinity };
  for (const now of [0, 1000, 2500, 3900, 5000]) s = tapStreak(s, now);
  assert.equal(s.count, 5);
  assert.equal(tapStreak(s, 6600).count, 1);
});
