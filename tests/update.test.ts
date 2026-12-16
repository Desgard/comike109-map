import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkForUpdates, compareVersions, formatUpdateTime, isNewerRelease, isNewerVersion, parseRelease, releaseName, parseTagRelease, type Release, TESTFLIGHT_URL } from '../src/lib/update';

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

const build = (versionCode: number, version = '1.9.0') =>
  parseRelease({ assets: [{ ...asset, name: `c109-map-${version}.apk`, label: `c109-map-${version}.apk (versionCode ${versionCode})` }] })!;

test('versionCode 从附件 label 读;没有或格式不对就没有', () => {
  assert.equal(build(19).versionCode, 19);
  for (const label of [undefined, null, '', 'c109-map-1.9.0.apk', '(versionCode x)', '(versionCode 0)']) {
    const r = parseRelease({ assets: [{ ...asset, label }] });
    assert.equal(r?.version, '1.2.0');
    assert.equal(r?.versionCode, undefined);
  }
});

test('同版本号只有 versionCode 更高才算新版', () => {
  assert.ok(isNewerRelease(build(19), '1.9.0', '18'));
  assert.ok(!isNewerRelease(build(18), '1.9.0', '18'));
  assert.ok(!isNewerRelease(build(17), '1.9.0', '18'));
  assert.ok(isNewerRelease(build(19), '1.8.5', '17'));
  assert.ok(isNewerRelease(build(30, '1.10.0'), '1.9.0', '29'));
  assert.ok(!isNewerRelease(build(99, '1.8.5'), '1.9.0', '18'));
});

test('versionCode 读不到时只比版本号', () => {
  const unlabeled = parseRelease({ assets: [{ ...asset, name: 'c109-map-1.9.0.apk', label: '' }] })!;
  assert.ok(!isNewerRelease(unlabeled, '1.9.0', '18'));
  assert.ok(isNewerRelease(unlabeled, '1.8.5', null));
  for (const local of [null, '', 'abc']) assert.ok(!isNewerRelease(build(19), '1.9.0', local));
  assert.ok(!isNewerRelease(build(19), '', '18'));
});

test('同版本号新构建的兼容约束:旧附件名不变,改名留档的包不会被选中,标签不变', () => {
  const next = { ...asset, name: 'c109-map-1.9.0.apk', label: 'c109-map-1.9.0.apk (versionCode 19)' };
  const json = { tag_name: 'APP1.9.0', assets: [{ ...asset, name: 'old-c109-map-1.9.0-18.apk' }, { ...asset, name: 'next-c109-map-1.9.0-20.apk' }, next] };
  assert.equal(parseRelease(json)?.versionCode, 19);
  assert.equal(parseTagRelease(json)?.version, '1.9.0');
  assert.ok(!isNewerRelease(parseTagRelease(json)!, '1.9.0', '9'));
  assert.equal(parseTagRelease({ tag_name: 'APP1.9.0-19' }), null);
});

test('同版本号的新构建在提示里带上 versionCode', () => {
  assert.equal(releaseName(build(19), '1.9.0'), '1.9.0 (19)');
  assert.equal(releaseName(build(19), '1.8.5'), '1.9.0');
  assert.equal(releaseName({ version: '1.9.0', url, size: 1, notes: '' }, '1.9.0'), '1.9.0');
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

test('热更新 runtime 是显式写死的号(x.y.z 或 x.y.z-n),不跟着 expo.version 走', () => {
  const { expo } = require('../app.json');
  assert.equal(typeof expo.runtimeVersion, 'string');
  assert.match(expo.runtimeVersion, /^\d+\.\d+\.\d+(-\d+)?$/);
});
