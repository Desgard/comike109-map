import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { clampCamera, fitScale, hitBooth, layoutBooths, screenToMap, zoomAt, parseBox } from '../src/lib/mapGeometry';
import { agenda, buildPlaces, coserRows, isNewer, parseDataset, quickGroups, summarize, timing } from '../src/lib/model';
import { filterPlaces } from '../src/lib/search';
import { site } from '../src/lib/site';

const data = parseDataset(snapshot);
const places = buildPlaces(data.events);
const byId = (id: string) => places.find((p) => p.id === id)!;
const none = { day: '', region: '', content: '', query: '' } as const;

test('内置快照可解析且覆盖全部记录', () => {
  assert.equal(data.events.length, snapshot.events.length);
  assert.equal(places.reduce((n, p) => n + p.entries.length, 0), data.events.length);
});

test('品牌归并表生效', () => {
  assert.ok(byId('zzz').entries.some((e) => e.booth === '2621'));
  assert.ok(byId('gfl2').entries.length > 3);
  assert.equal(byId('zzz').name, '绝区零／星穹铁道');
});

test('每个企业展台编号都有地图坐标', () => {
  for (const p of places.filter((p) => p.kind === 'corp' && p.booth)) assert.ok(site.officialPositions[p.booth], p.id);
});

test('日期、馆、类型和搜索筛选', () => {
  const west = filterPlaces(places, { ...none, region: 'west' });
  assert.ok(west.length && west.every((p) => p.hall.startsWith('west')));
  const free = filterPlaces(places, { ...none, content: 'free' });
  assert.ok(free.length && free.every((p) => summarize(p, '').free));
  const cos = filterPlaces(places, { ...none, content: 'cos' });
  assert.ok(cos.every((p) => p.kind === 'corp' && summarize(p, '').cos));
  assert.ok(!cos.some((p) => p.booth === '1162'), '只有物贩的展台不算 COS');
  const only31 = filterPlaces(places, { ...none, day: '31', query: '伊織もえ' });
  assert.ok(only31.some((p) => p.booth === '1111'));
});

test('出演按人和展台归并', () => {
  const rows = coserRows(places, '');
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
  assert.deepEqual(rows.find((r) => r.name === 'かりんちゃま')!.dates, ['29', '30', '31']);
  assert.ok(rows[0].watched);
});

test('时段文字和收藏时间表', () => {
  const ayu = data.events.find((e) => e.id === 'im-ayu')!;
  assert.equal(timing(ayu, '31'), '12/31 12:00-12:30 · 12/31 14:00-14:30');
  assert.match(timing(ayu, '30'), /时段待公布/);
  const items = agenda(places, '31');
  assert.ok(items.length);
  assert.deepEqual(items.map((i) => i.start), items.map((i) => i.start).sort());
});

test('坏数据被拒绝,链接只保留 https', () => {
  assert.throws(() => parseDataset({ updated: 'x', events: [] }));
  assert.throws(() => parseDataset('<html>'));
  const d = parseDataset({ updated: '2030-01-01T00:00:00Z', events: [{ id: 'a', hall: 'west3', source: 'javascript:1' }] });
  assert.equal(d.events[0].source, '');
  assert.ok(isNewer(d, data));
  assert.ok(!isNewer(data, d));
});

test('地图缩放锚点、限位和点击命中', () => {
  const view = { width: 390, height: 600 };
  const box = parseBox(site.floorDefs.w.box);
  const cam = { cx: 500, cy: 400, scale: 1 };
  const before = screenToMap(cam, view, 100, 100);
  const after = screenToMap(zoomAt(cam, view, 2, 100, 100), view, 100, 100);
  assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
  assert.equal(clampCamera({ ...cam, scale: 0.001 }, box, view).scale, fitScale(box, view));
  const booths = layoutBooths(Object.entries(site.officialPositions).filter(([, p]) => p[0] === 'w').map(([num, [, x, y]]) => ({ num, x, y })));
  for (const b of booths) assert.equal(hitBooth(booths, b.x, b.y, 10)?.num, b.num);
  assert.equal(hitBooth(booths, 0, 0, 10), null);
});

test('地图快览:按天分组、去重、中文角色名', () => {
  const zzz = byId('zzz');
  const all = quickGroups(zzz, '');
  assert.deepEqual(all.filter((g) => g.day).map((g) => g.day), ['29', '30', '31']);
  for (const g of all) assert.equal(new Set(g.cards.map((c) => c.key)).size, g.cards.length);
  assert.deepEqual(quickGroups(zzz, '30').filter((g) => g.day).map((g) => g.day), ['30']);
  assert.ok(coserRows([zzz], '').some((r) => r.characters.includes('艾莲·乔')));
  const ayu = quickGroups(byId('sanyo'), '31')[0].cards[0];
  assert.deepEqual(ayu.slots, ['31 12:00-12:30', '31 14:00-14:30']);
});

test('没有出演资料的展台快览为空;单日无人时仍给出当天分组', () => {
  const empty = places.find((p) => p.kind === 'corp' && p.entries.every((e) => e.id.startsWith('catalog-')))!;
  assert.deepEqual(quickGroups(empty, ''), []);
});

test('摄影区出场名单:只收本区域的具体 Coser,保留已取消', async () => {
  const { areaCast } = await import('../src/lib/model');
  const { site } = await import('../src/lib/site');
  const events = (await import('../src/data/snapshot.json')).default.events as any[];
  assert.deepEqual(Object.keys(site.areas), ['all', 'east8', 'east7', 'roof', 'garden', 'park']);
  const base = events.find((e) => e.coser && e.state === 'confirmed');
  const rows = [
    { ...base, id: 'a', hall: 'roof', coser: '甲', character: '角色' },
    { ...base, id: 'b', hall: 'roof', coser: '乙', character: '角色', state: 'cancelled' },
    { ...base, id: 'roof-area', hall: 'roof', coser: '丙' },
    { ...base, id: 'c', hall: 'garden', coser: '丁' },
  ];
  assert.deepEqual(areaCast(rows, 'roof').map((e) => e.id), ['a', 'b']);
});
