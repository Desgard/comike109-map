import assert from 'node:assert/strict';
import { test } from 'node:test';
import cosersSnapshot from '../src/data/cosers.json';
import snapshot from '../src/data/snapshot.json';
import { castItems, groupCasts } from '../src/lib/castCards';
import { acceptsCosers, parseCosers, sameCosers } from '../src/lib/cosers';
import { buildPlaces, parseDataset } from '../src/lib/model';
import { accountsFor, bindDirectory, profileIndex, profileKeyFor } from '../src/lib/profiles';
import type { EventRecord } from '../src/lib/types';

const ev = (o: Partial<EventRecord>): EventRecord =>
  ({ id: 'e', hall: 'west4', booth: '1332', brand: 'B', coser: 'A', character: 'c', notes: '', source: '', profile: '', reference: '', photo: '', dates: ['29'], slots: [], state: 'confirmed', updatedAt: '', ...o }) as EventRecord;
const feed = (people: unknown[], eventsUpdated = '2026-12-15T08:00:00Z') => ({ schemaVersion: 1, people, eventsUpdated, events: [] });
const x = (h: string) => `https://x.com/${h}`;
const person = (name: string, handles: string[] = [], ids: string[] = []) => ({ name, xAccounts: handles.map(x), appearanceEventIds: ids });
/** 站点自带的名单(site.watch)也在 all 里,按「相对无名录时」的增量断言 */
const baseSize = (events: EventRecord[]) => profileIndex(buildPlaces(events)).all.size;
const index = (events: EventRecord[], people: unknown[]) => {
  const places = bindDirectory(buildPlaces(events), parseCosers(feed(people)));
  return { places, ...profileIndex(places) };
};

test('schemaVersion 不是 1、或结构不对的名录被拒绝', () => {
  assert.throws(() => parseCosers({ ...feed([person('A')]), schemaVersion: 2 }));
  assert.throws(() => parseCosers({ people: [person('A')] }));
  assert.throws(() => parseCosers(feed([])));
  assert.throws(() => parseCosers(null));
  assert.equal(parseCosers(feed([person('A'), { name: '' }, null])).people.length, 1);
});

test('名录不比当前旧才替换;内容相同不算变化', () => {
  const a = parseCosers(feed([person('A')], '2026-12-15T08:00:00Z'));
  const older = parseCosers(feed([person('B')], '2026-12-14T08:00:00Z'));
  assert.equal(acceptsCosers(older, a), false);
  assert.equal(acceptsCosers(parseCosers(feed([person('B')], '2026-12-15T09:00:00Z')), a), true);
  assert.equal(sameCosers(a, parseCosers(feed([person('A')], '2026-12-15T08:00:00Z'))), true);
});

test('接口失败/格式不符时保留上次名录:坏数据 parse 抛错,调用方不替换', () => {
  let current = parseCosers(feed([person('A')]));
  const accept = (raw: unknown) => {
    try {
      const next = parseCosers(raw);
      if (acceptsCosers(next, current)) current = next;
    } catch {}
  };
  accept({ schemaVersion: 2, people: [person('Z')] });
  accept('HTTP 500');
  accept(undefined);
  assert.deepEqual(current.people.map((p) => p.name), ['A']);
});

test('已有出演者沿用原 key,出展 id 连到同一人,不产生重复', () => {
  const { all, byEvent, places } = index([ev({ id: 'e1', coser: 'A', profile: x('a_cos') })], [person('A', ['a_cos'], ['e1'])]);
  assert.equal(all.size, baseSize([ev({ id: 'e1', coser: 'A' })]));
  assert.equal(byEvent.get('e1'), 'a');
  assert.equal(profileKeyFor(places, { id: 'e1', coser: 'A' }), 'a');
  assert.equal(all.get('a')!.events.length, 1);
});

test('没有出展 id 的人只进名单,详情有 X 账号链接、没有出演', () => {
  const { all, places } = index([ev({ id: 'e1', coser: 'A' })], [person('A', [], ['e1']), person('Nobody', ['nobody_x'])]);
  assert.equal(all.size, baseSize([ev({ id: 'e1', coser: 'A' })]) + 1);
  const p = all.get('nobody')!;
  assert.equal(p.events.length, 0);
  assert.deepEqual(accountsFor(p).map((a) => a.url), [x('nobody_x')]);
  // 出演卡只来自出演记录,名录里没出展的人不会进
  const cards = groupCasts(castItems(places, '', (e) => ({ key: profileKeyFor(places, e) })), 'az');
  assert.equal(cards.length, 1);
});

test('同艺名不同账号的不同人不合并', () => {
  const { all } = index([ev({ id: 'e1', coser: 'あぷ', profile: x('apu0u0') })], [person('あぷ', ['apcos__nya']), person('あぷ', ['apu0u0'], ['e1'])]);
  assert.equal(all.size, baseSize([ev({ id: 'e1', coser: 'あぷ', profile: x('apu0u0') })]) + 1);
  const withEvents = [...all.values()].filter((p) => p.events.length);
  assert.equal(withEvents.length, 1);
  assert.equal(accountsFor(withEvents[0])[0].url, x('apu0u0'));
  const other = [...all.values()].find((p) => !p.events.length && p.name === 'あぷ')!;
  assert.deepEqual(accountsFor(other).map((a) => a.url), [x('apcos__nya')]);
});

test('名录合并不改变已有 key(收藏兼容),不改变出演记录的归属', () => {
  const events = [ev({ id: 'e1', coser: 'A', profile: x('a1') }), ev({ id: 'e2', coser: 'A', profile: x('a2') })];
  const before = profileIndex(buildPlaces(events));
  const after = index(events, [person('A', ['a1'], ['e1']), person('A', ['a2'], ['e2'])]);
  assert.ok(before.all.has('a~a1') && before.all.has('a~a2'));
  assert.deepEqual([...after.all.keys()].sort(), [...before.all.keys()].sort());
  assert.equal(after.byEvent.get('e1'), before.byEvent.get('e1'));
});

test('最新数据:出演卡片数不变,名单为全部名录人数', () => {
  const places = buildPlaces(parseDataset(snapshot).events);
  const cards = (p: typeof places) => {
    const idx = profileIndex(p);
    return groupCasts(castItems(p, '', (e) => { const key = profileKeyFor(p, e); return key ? { key, name: idx.all.get(key)?.name } : undefined; }), 'az').length;
  };
  const baseKeys = [...profileIndex(places).all.keys()];
  const baseCards = cards(places);
  const dir = parseCosers(cosersSnapshot);
  const merged = buildPlaces(parseDataset(snapshot).events);
  bindDirectory(merged, dir);
  const all = profileIndex(merged).all;
  assert.equal(cards(merged), baseCards);
  assert.ok(baseKeys.every((k) => all.has(k)), '已有 key 全部保留');
  assert.ok(all.size >= dir.people.length - 5 && all.size >= baseKeys.length);
  assert.ok([...all.values()].some((p) => !p.events.length && accountsFor(p).length));
});
