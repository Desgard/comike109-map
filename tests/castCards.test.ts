import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { castItems, groupByDate, groupCasts } from '../src/lib/castCards';
import { buildPlaces, coserRows, parseDataset } from '../src/lib/model';
import { profileIndex, profileKeyFor } from '../src/lib/profiles';
import type { EventRecord, Place } from '../src/lib/types';

let n = 0;
const ev = (o: Partial<EventRecord>): EventRecord =>
  ({ id: `t${++n}`, hall: 'west4', booth: '1332', coser: 'A', character: '', dates: ['29'], slots: [], state: 'confirmed', photo: '', ...o }) as EventRecord;
const place = (id: string, entries: EventRecord[]): Place => ({ id, hall: 'west4', booth: id, name: id, kind: 'corp', entries }) as unknown as Place;

test('同一 Coser 多展台多日期合并成一张卡,按日期时间排序', () => {
  const p1 = place('p1', [ev({ coser: 'A', dates: ['31', '29'], character: '角色甲', slots: ['29 14:00-15:00', '29 10:00-11:00'] })]);
  const p2 = place('p2', [ev({ coser: 'A', dates: ['30'], character: '' })]);
  const cards = groupCasts(castItems([p1, p2], '', () => ({ key: 'a' })), 'az');
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].items.map((i) => `${i.date}@${i.place.id}`), ['29@p1', '30@p2', '31@p1']);
  assert.deepEqual(cards[0].items[0].times, ['10:00-11:00', '14:00-15:00']);
  assert.deepEqual(groupByDate(cards[0].items).map((g) => g.date), ['29', '30', '31']);
});

test('角色待公布的条目保留(role 为空)', () => {
  const items = castItems([place('p', [ev({ character: '' })])], '');
  assert.equal(items.length, 1);
  assert.equal(items[0].role, '');
});

test('不同 key 的同名者不合并;无 key 时仅名字完全相同才合并', () => {
  const p = place('p', [ev({ coser: 'S', id: 's1' }), ev({ coser: 'S', id: 's2' }), ev({ coser: 'T' }), ev({ coser: 'T' }), ev({ coser: 'T ' })]);
  const cards = groupCasts(castItems([p], '', (e) => (e.coser === 'S' ? { key: e.id === 's1' ? 's~a' : 's~b' } : undefined)), 'az');
  assert.equal(cards.filter((c) => c.name === 'S').length, 2);
  // 'T' 与 'T ' 名字不完全相同,保守不合并;两条 T 同天同角色同展台已去重
  assert.equal(cards.filter((c) => c.name.trim() === 'T').length, 2);
});

test('日期筛选后只留当天条目,当天没有的 Coser 不出现', () => {
  const p1 = place('p1', [ev({ coser: 'A', dates: ['29', '31'] }), ev({ coser: 'B', dates: ['30'] })]);
  const cards = groupCasts(castItems([p1], '31', (e) => ({ key: e.coser })), 'az');
  assert.deepEqual(cards.map((c) => c.name), ['A']);
  assert.deepEqual(cards[0].items.map((i) => i.date), ['31']);
});

test('已取消、占位、物贩记录不进来;日期待公布排最后', () => {
  const p = place('p', [ev({ coser: 'A', state: 'cancelled' }), ev({ coser: '名单待公布' }), ev({ coser: 'A', dates: [] }), ev({ coser: 'A', dates: ['29'] })]);
  const items = castItems([p], '');
  assert.deepEqual(groupCasts(items, 'az')[0].items.map((i) => i.date), ['29', '']);
});

test('排序稳定:同名顺序不随输入抖动', () => {
  const p = place('p', [ev({ coser: 'Bob' }), ev({ coser: 'Amy' }), ev({ coser: 'Cat' })]);
  const run = () => groupCasts(castItems([p], ''), 'az').map((c) => c.name);
  assert.deepEqual(run(), ['Amy', 'Bob', 'Cat']);
  assert.deepEqual(run(), run());
});

test('快照:合并后每人唯一,条目不少于原来的卡片、信息不丢', () => {
  const places = buildPlaces(parseDataset(snapshot).events);
  const index = profileIndex(places);
  const identify = (e: EventRecord) => {
    const key = profileKeyFor(places, e);
    return key ? { key, name: index.all.get(key)?.name } : undefined;
  };
  for (const day of ['', '29', '30', '31']) {
    const old = coserRows(places, day);
    const items = castItems(places, day, identify);
    const cards = groupCasts(items, 'az');
    assert.ok(cards.length <= old.length, day);
    assert.equal(new Set(cards.map((c) => c.key)).size, cards.length);
    // 每个旧卡片(人+展台)在新卡片里都有对应展台条目
    const have = new Set(items.map((i) => `${i.place.id}|${i.coser}`));
    for (const r of old) assert.ok(have.has(`${r.place.id}|${r.name}`) || items.some((i) => i.place.id === r.place.id && i.coser.normalize('NFKC') === r.name.normalize('NFKC')), `${day} ${r.name}`);
    if (day === '') {
      const cards天川 = cards.filter((c) => c.name.includes('天川星夏'));
      assert.equal(cards天川.length, 1);
    }
  }
});

test('Coser 按 X 粉丝数从多到少,缺失/0 排最后,并列按名字稳定', () => {
  const p = place('p', ['Delta', 'Bravo', 'Echo', 'Alpha', 'Charlie'].map((coser) => ev({ coser })));
  const counts: Record<string, number> = { Delta: 500, Bravo: 500, Echo: 0, Alpha: 9000 };
  const names = (sort: 'followers' | 'az') =>
    groupCasts(castItems([p], '', (e) => ({ key: e.coser, name: e.coser })), sort, (c) => counts[c.name] ?? 0).map((c) => c.name);
  assert.deepEqual(names('followers'), ['Alpha', 'Bravo', 'Delta', 'Charlie', 'Echo']);
  assert.deepEqual(names('az'), ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']);
});
