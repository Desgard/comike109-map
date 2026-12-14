import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTHORS } from '../src/lib/authors';
import { fixedLabel } from '../src/lib/i18n';

test('关于作者:TAKI 在前、冬瓜在后,链接都是 https 且中文链接名有英日译名', () => {
  assert.deepEqual(AUTHORS.map((a) => a.name), ['TAKI', '冬瓜']);
  for (const a of AUTHORS) {
    assert.ok(a.links.length, a.name);
    for (const [label, url] of a.links) {
      assert.match(url, /^https:\/\//);
      if (/\p{Script=Han}/u.test(label)) assert.notEqual(fixedLabel('en', label), label, label);
    }
  }
});
