import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { parseSavedCosers, toggleCoser } from '../src/lib/favorites';
import { buildPlaces, parseDataset } from '../src/lib/model';
import { profileIndex } from '../src/lib/profiles';

test('Coser 收藏:点一下收藏,再点取消,只存键和名字', () => {
  const [profile] = profileIndex(buildPlaces(parseDataset(snapshot).events)).all.values();
  const saved = toggleCoser([], profile);
  assert.deepEqual(saved, [{ key: profile.key, name: profile.name }]);
  assert.deepEqual(parseSavedCosers(JSON.stringify(saved)), saved);
  assert.deepEqual(toggleCoser(saved, profile), []);
});

test('本机存的收藏坏了不影响启动', () => {
  assert.deepEqual(parseSavedCosers(null), []);
  assert.deepEqual(parseSavedCosers('{'), []);
  assert.deepEqual(parseSavedCosers('{"key":"a"}'), []);
  assert.deepEqual(parseSavedCosers('[null,1,{"key":"a"},{"key":"b","name":"B"},{"key":"b","name":"B"}]'), [{ key: 'b', name: 'B' }]);
});
