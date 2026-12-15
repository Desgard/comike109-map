import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTHORS, pairs } from '../src/lib/authors';
import { fixedLabel } from '../src/lib/i18n';

test('关于作者:TAKI、冬瓜、ClanTri 依次,链接都是 https 且中文链接名有英日译名', () => {
  assert.deepEqual(AUTHORS.map((a) => a.name), ['TAKI', '冬瓜', 'ClanTri']);
  for (const a of AUTHORS) {
    assert.ok(a.links.length, a.name);
    for (const [label, url] of a.links) {
      assert.match(url, /^https:\/\//);
      if (/\p{Script=Han}/u.test(label)) assert.notEqual(fixedLabel('en', label), label, label);
    }
  }
});

test('关于作者:ClanTri 的 X 与小红书主页,不带追踪参数', () => {
  const a = AUTHORS.find((x) => x.id === 'clantri')!;
  assert.deepEqual(a.links, [
    ['X', 'https://x.com/clantrii'],
    ['小红书', 'https://www.xiaohongshu.com/user/profile/652f8ca7000000002a0344ab'],
  ]);
});

test('关于作者:两列分行,奇数个时最后一行只有一格', () => {
  assert.deepEqual(pairs([]), []);
  assert.deepEqual(pairs([1, 2]), [[1, 2]]);
  assert.deepEqual(pairs([1, 2, 3]), [[1, 2], [3]]);
});
