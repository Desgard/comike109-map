import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageExtension } from '../src/lib/imageType';

test('按文件头认图片格式,非图片返回空串', () => {
  const of = (...b: number[]) => imageExtension(new Uint8Array(b));
  assert.equal(of(0xff, 0xd8, 0xff, 0xe0), 'jpg');
  assert.equal(of(0x89, 0x50, 0x4e, 0x47), 'png');
  assert.equal(of(0x47, 0x49, 0x46, 0x38, 0x39), 'gif');
  assert.equal(of(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50), 'webp');
  assert.equal(of(0x3c, 0x68, 0x74, 0x6d, 0x6c), '');
  assert.equal(of(), '');
});
