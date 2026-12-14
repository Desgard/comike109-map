import assert from 'node:assert/strict';
import { test } from 'node:test';
import { screenName } from '../src/lib/screens';

test('路由只映射成固定页面名,不带参数', () => {
  assert.equal(screenName([]), 'booths');
  assert.equal(screenName(['(tabs)']), 'booths');
  assert.equal(screenName(['(tabs)', 'map']), 'map');
  assert.equal(screenName(['(tabs)', 'favorites']), 'favorites');
  assert.equal(screenName(['(tabs)', 'info']), 'info');
  assert.equal(screenName(['place', '[id]']), 'booth_detail');
  assert.equal(screenName(['coser', '[key]']), 'coser_detail');
  assert.equal(screenName(['place', '123']), undefined);
  assert.equal(screenName(['_sitemap']), undefined);
});
