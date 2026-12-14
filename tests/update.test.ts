import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNewerVersion, parseRelease } from '../src/lib/update';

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
