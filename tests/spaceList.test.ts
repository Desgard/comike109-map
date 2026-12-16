import assert from 'node:assert/strict';
import { test } from 'node:test';
import cosersSnapshot from '../src/data/cosers.json';
import { type CircleLink, parseCircleLinks, parseCosers, sameCosers } from '../src/lib/cosers';
import { type Cell, type Circle, loadDirectory, loadLookup, searchDays } from '../src/lib/lookup';
import { buildPlaces } from '../src/lib/model';
import { compareBooth, filterSpaceRows, searchSpaceDays, type SpaceFilter, spaceRows } from '../src/lib/spaceList';
import type { EventRecord } from '../src/lib/types';

const cell = (booth: string, hall: string): Cell => ({ booth, hall, block: booth[0], x: 0, y: 0 });
const circle = (id: number, brand: string, author = brand, genre = ''): Circle => ({ suffix: 'a', brand, author, genre, id });
const ev = (o: Partial<EventRecord>): EventRecord =>
  ({ id: 'e', hall: 'circle', booth: '西1 め13ab', brand: 'めろん堂', coser: 'みかん', character: 'c', notes: '', source: '', profile: '', reference: '', photo: '', dates: ['29'], slots: [], state: 'confirmed', updatedAt: '', ...o }) as EventRecord;

const cells = [cell('め13', 'w1'), cell('あ02', 'w1'), cell('あ10', 'w1'), cell('ア05', 'e2'), cell('A01', 'e1'), cell('a03', 's1'), cell('a04', 's1')];
const directory = new Map<string, Circle[]>([
  ['め13', [circle(1, 'めろん堂')]],
  ['あ02', [circle(2, '青空', '空子', '創作')]],
  ['あ10', [circle(3, '夕焼け')]],
  ['ア05', [circle(4, 'アトリエ')]],
  ['A01', [circle(5, 'Alpha')]],
  ['a03', [circle(6, 'south')]],
]);
const links = new Map<number, CircleLink>([[6, [6, 'Minami_Cos', 1]]]);
const rows = (events: EventRecord[] = [ev({})], day = '29') => spaceRows(cells, directory, buildPlaces(events), links, day);
const none: SpaceFilter = { hall: '', verified: false, query: '' };
const booths = (f: Partial<SpaceFilter>) => filterSpaceRows(rows(), { ...none, ...f }).map((r) => r.booth);

test('桌号自然升序:东 A–Z、ア,西 あ,南 a', () => {
  assert.deepEqual(['a03', 'あ10', 'ア05', 'あ02', 'め13', 'A01'].sort(compareBooth), ['A01', 'ア05', 'あ02', 'あ10', 'め13', 'a03']);
});

test('有已核实 Coser 的在前,其余按桌号;没有社团的空桌不列', () => {
  assert.deepEqual(booths({}), ['め13', 'A01', 'ア05', 'あ02', 'あ10', 'a03']);
  assert.deepEqual(rows()[0].cosers, ['みかん']);
});

test('已取消或不在当天的记录不算已核实', () => {
  assert.equal(rows([ev({ state: 'cancelled' })]).every((r) => !r.cosers.length), true);
  assert.equal(rows([ev({ dates: ['30'] })]).every((r) => !r.cosers.length), true);
});

test('馆、已核实筛选', () => {
  assert.deepEqual(booths({ hall: 'w1' }), ['め13', 'あ02', 'あ10']);
  assert.deepEqual(booths({ hall: 's1' }), ['a03']);
  assert.deepEqual(booths({ verified: true }), ['め13']);
});

test('搜索:桌号、区块、社团、作者、分类、Coser、X 账号', () => {
  assert.deepEqual(booths({ query: 'あ2' }), ['あ02']);
  assert.deepEqual(booths({ query: '西1 あ10b' }), ['あ10']);
  assert.deepEqual(booths({ query: 'あ' }), ['あ02', 'あ10']);
  assert.deepEqual(booths({ query: '夕焼け' }), ['あ10']);
  assert.deepEqual(booths({ query: '空子' }), ['あ02']);
  assert.deepEqual(booths({ query: '創作' }), ['あ02']);
  assert.deepEqual(booths({ query: 'みかん' }), ['め13']);
  assert.deepEqual(booths({ query: '@minami_cos' }), ['a03']);
  assert.deepEqual(booths({ query: '夕焼け', hall: 's1' }), []);
});

test('内置数据:三天都能列出,id 与摊位查询的收藏键同一格式', () => {
  for (const day of ['29', '30', '31']) {
    const list = spaceRows(loadLookup().cells, loadDirectory(day), [], new Map(), day);
    assert.ok(list.length > 5000, `${day}: ${list.length}`);
    assert.ok(list.every((r) => r.id === `space/${day}/${r.booth}`));
  }
});

test('circleBooths:接口对象压成元组,缓存往返不变,坏值丢弃', () => {
  const raw = {
    circleBooths: [
      { id: 'circle:24034571', xHandle: 'abc_1', coserCandidate: true, accountStatus: 'contributor_reviewed', menuSources: ['https://x.com/a/status/1', 'javascript:alert(1)'] },
      { id: 'circle:24024598', xHandle: '../evil', coserCandidate: false, accountStatus: 'unverified' },
      { id: 'nope' },
      null,
    ],
  };
  const parsed = parseCircleLinks(raw);
  assert.deepEqual(parsed, [[24034571, 'abc_1', 3, 'https://x.com/a/status/1'], [24024598, '', 0]]);
  assert.deepEqual(parseCircleLinks(JSON.parse(JSON.stringify({ circles: parsed }))), parsed);
  assert.equal(parseCircleLinks({}), undefined);
  assert.equal(parseCircleLinks({ circleBooths: [] }), undefined);
});

test('名录带 / 不带摊位关联;仅关联变化也算变化;内置名录带关联', () => {
  const feed = { schemaVersion: 1, people: [{ name: 'A' }], eventsUpdated: 't' };
  const a = parseCosers(feed);
  assert.equal('circles' in a, false);
  const b = parseCosers({ ...feed, circles: [[1, 'a', 1]] });
  assert.equal(sameCosers(a, b), false);
  assert.ok((parseCosers(cosersSnapshot).circles?.length ?? 0) > 1000);
});

test('三天搜索:当前日期在前,其余按日期', () => {
  assert.deepEqual(searchDays('29'), ['29', '30', '31']);
  assert.deepEqual(searchDays('30'), ['30', '29', '31']);
  assert.deepEqual(searchDays('31'), ['31', '29', '30']);
});

test('三天搜索:每条结果带各自的日期与收藏键,馆/已核实筛选照常生效,空词不出结果', () => {
  const days = searchDays('30').map((d) => rows([ev({ dates: ['31'] })], d));
  const hit = searchSpaceDays(days, { ...none, query: 'めろん' });
  assert.deepEqual(hit.map((r) => r.id), ['space/30/め13', 'space/29/め13', 'space/31/め13']);
  assert.deepEqual(searchSpaceDays(days, { ...none, query: 'めろん', verified: true }).map((r) => r.day), ['31']);
  assert.deepEqual(searchSpaceDays(days, { ...none, query: 'めろん', hall: 's1' }), []);
  assert.deepEqual(searchSpaceDays(days, { ...none, query: '  ' }), []);
});

test('三天搜索:内置名录里只在某一天出摊的社团,从别的日期也搜得到', () => {
  const load = (d: string) => spaceRows(loadLookup().cells, loadDirectory(d), [], new Map(), d);
  const target = load('31').flatMap((r) => r.circles).find((c) => c.brand.length > 6 && !['29', '30'].some((d) => load(d).some((r) => r.search.includes(c.brand.toLowerCase()))))!;
  const f = { ...none, query: target.brand };
  const found = searchSpaceDays(searchDays('29').map(load), f);
  assert.ok(found.some((r) => r.day === '31' && r.circles.some((c) => c.id === target.id)));
});
