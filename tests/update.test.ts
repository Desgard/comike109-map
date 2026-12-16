import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkForUpdates, compareVersions, formatUpdateTime, isNewerVersion, parseRelease, parseTagRelease, type Release, TESTFLIGHT_URL } from '../src/lib/update';

const url = 'https://github.com/Desgard/comike109-map/releases/download/APP1.1/c109-map-1.2.0.apk';
const asset = { name: 'c109-map-1.2.0.apk', size: 100, browser_download_url: url };

test('版本号按数字比较', () => {
  assert.ok(isNewerVersion('1.10.0', '1.9.9'));
  assert.ok(isNewerVersion('2.0.0', '1.99.99'));
  assert.ok(!isNewerVersion('1.2.0', '1.2.0'));
  assert.ok(!isNewerVersion('1.1.1', '1.2.0'));
});

test('只认本仓库正式 Release 里的 APK', () => {
  assert.equal(parseRelease({ assets: [asset], body: '说明' })?.version, '1.2.0');
  assert.equal(parseRelease({ assets: [asset], draft: true }), null);
  assert.equal(parseRelease({ assets: [asset], prerelease: true }), null);
  assert.equal(parseRelease({ assets: [{ ...asset, browser_download_url: 'https://example.com/c109-map-1.2.0.apk' }] }), null);
  assert.equal(parseRelease({ assets: [{ ...asset, name: 'other.apk' }] }), null);
  assert.equal(parseRelease({ message: 'API rate limit exceeded' }), null);
});

test('语义化比较:位数、预发布、认不出的版本号', () => {
  assert.ok(isNewerVersion('1.10.0', '1.9.0'));
  assert.ok(!isNewerVersion('1.9.0', '1.10.0'));
  assert.ok(isNewerVersion('1.9.0', '1.9.0-beta.2'));
  assert.ok(isNewerVersion('1.9.0-beta.10', '1.9.0-beta.2'));
  assert.equal(compareVersions('1.9', '1.9.0'), 0);
  assert.equal(compareVersions('1.9.0+5', '1.9.0'), 0);
  assert.ok(!isNewerVersion('abc', '1.9.0'));
  assert.ok(!isNewerVersion('1.9.0', ''));
});

test('iOS 只认正式 Release 的 APPx.y.z 标签,指向 TestFlight', () => {
  assert.deepEqual(parseTagRelease({ tag_name: 'APP1.9.0' }), { version: '1.9.0', url: TESTFLIGHT_URL, size: 0, notes: '' });
  assert.equal(parseTagRelease({ tag_name: 'APP1.3' }), null);
  assert.equal(parseTagRelease({ tag_name: 'APP1.9.0', draft: true }), null);
  assert.equal(parseTagRelease({ tag_name: 'APP1.9.0', prerelease: true }), null);
  assert.equal(parseTagRelease({ message: 'API rate limit exceeded' }), null);
});

const release: Release = { version: '1.9.0', url, size: 1, notes: '' };
const fail = async (): Promise<never> => {
  throw new Error('offline');
};

test('有大更新时不查热更新', async () => {
  let hotCalls = 0;
  const result = await checkForUpdates({ major: async () => release, hot: async () => (hotCalls++, true) });
  assert.deepEqual(result, { kind: 'major', release });
  assert.equal(hotCalls, 0);
});

test('无大更新时查热更新', async () => {
  const calls: string[] = [];
  const major = async () => (calls.push('major'), null);
  assert.deepEqual(await checkForUpdates({ major, hot: async () => (calls.push('hot'), true) }), { kind: 'restart' });
  assert.deepEqual(calls, ['major', 'hot']);
  assert.deepEqual(await checkForUpdates({ major, hot: async () => false }), { kind: 'latest' });
  assert.deepEqual(await checkForUpdates({ major, hot: fail }), { kind: 'hotFailed' });
});

test('GitHub 查询失败仍查热更新', async () => {
  let hotCalls = 0;
  assert.deepEqual(await checkForUpdates({ major: fail, hot: async () => (hotCalls++, true) }), { kind: 'restart' });
  assert.deepEqual(await checkForUpdates({ major: fail, hot: async () => (hotCalls++, false) }), { kind: 'majorFailed' });
  assert.equal(hotCalls, 2);
});

test('两者都失败给失败结果;热更新不可用时跳过', async () => {
  assert.deepEqual(await checkForUpdates({ major: fail, hot: fail }), { kind: 'failed' });
  assert.deepEqual(await checkForUpdates({ major: fail, hot: null }), { kind: 'failed' });
  assert.deepEqual(await checkForUpdates({ major: async () => null, hot: null }), { kind: 'latest' });
});

test('热更新发布时间格式化为本地时区的 12 位 YYYYMMDDHHmm', () => {
  assert.equal(formatUpdateTime(new Date(2026, 11, 16, 14, 31, 59)), '202612161431');
  assert.equal(formatUpdateTime(new Date(2027, 0, 5, 9, 7)), '202701050907');
  assert.equal(formatUpdateTime(new Date(2026, 11, 31, 0, 0)), '202612310000');
});

test('拿不到发布时间时不显示假时间', () => {
  assert.equal(formatUpdateTime(undefined), '');
  assert.equal(formatUpdateTime(null), '');
  assert.equal(formatUpdateTime(new Date(NaN)), '');
  assert.equal(formatUpdateTime(new Date(0)), '');
});
