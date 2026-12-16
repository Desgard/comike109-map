import assert from 'node:assert/strict';
import { test } from 'node:test';
import cosersSnapshot from '../src/data/cosers.json';
import snapshot from '../src/data/snapshot.json';
import { parseCosers, sameCosers } from '../src/lib/cosers';
import { eventProductPicture, goodsFor, goodsPictures, parseGoods, withoutShownGoods } from '../src/lib/goods';
import { buildPlaces, parseDataset } from '../src/lib/model';

const raw = { id: 'perks-x-c109-merch', title: '品书', type: 'merchandise', brand: 'X', hall: 'west34', booth: '1151', dates: ['29', '30'], state: 'confirmed', notes: '¥1,000', source: 'https://example.com/goods' };
const goods = parseGoods([raw])!;
const corp = { kind: 'corp' as const, hall: 'west3', booth: '1151' };

test('字段缺失返回 undefined,空数组仍是空数组', () => {
  assert.equal(parseGoods(undefined), undefined);
  assert.equal(parseGoods('x'), undefined);
  assert.deepEqual(parseGoods([]), []);
});

test('坏条目丢掉:无来源、非 https、无摊号、无标题、null', () => {
  assert.deepEqual(parseGoods([null, 3, { ...raw, source: '' }, { ...raw, source: 'http://a.b/' }, { ...raw, booth: '' }, { ...raw, title: '' }]), []);
  assert.deepEqual(parseGoods([{ ...raw, dates: null, notes: 5 }])!.map((g) => [g.dates, g.notes]), [[[], '']]);
});

test('按区 + 摊号 + 日期 + 状态匹配', () => {
  assert.equal(goodsFor(corp, goods, '').length, 1);
  assert.equal(goodsFor(corp, goods, '29').length, 1);
  assert.equal(goodsFor(corp, goods, '31').length, 0);
  assert.equal(goodsFor({ ...corp, hall: 'south3' }, goods, '').length, 0);
  assert.equal(goodsFor({ ...corp, booth: '1111' }, goods, '').length, 0);
  assert.equal(goodsFor({ ...corp, kind: 'circle' }, goods, '').length, 0);
  assert.equal(goodsFor(corp, parseGoods([{ ...raw, state: 'cancelled' }])!, '').length, 0);
});

test('名录:旧接口 / 旧缓存没有这一段也能解析;写缓存再读回不丢', () => {
  const people = [{ name: 'A', xAccounts: [], appearanceEventIds: [] }];
  const old = parseCosers({ schemaVersion: 1, people });
  assert.equal(old.goods, undefined);
  const next = parseCosers({ schemaVersion: 1, people, enterpriseGoods: [raw] });
  assert.deepEqual(next.goods, goods);
  assert.deepEqual(parseCosers(JSON.parse(JSON.stringify(next))), next);
  assert.equal(sameCosers(old, next), false);
});

test('内置名录里的五家都能挂到内置展台上', () => {
  const places = buildPlaces(parseDataset(snapshot).events);
  const bundled = parseCosers(cosersSnapshot).goods!;
  assert.equal(bundled.length, 5);
  for (const g of bundled) assert.ok(places.some((p) => goodsFor(p, [g], '').length), `${g.id} #${g.booth}`);
});

test('活动列表去掉已在品书区显示的条目,其余保留', () => {
  const events = parseDataset(snapshot).events.slice(0, 3);
  assert.equal(withoutShownGoods(events, [], ''), events);
  assert.deepEqual(withoutShownGoods(events, [{ ...goods[0], id: events[0].id }], '').map((e) => e.id), events.slice(1).map((e) => e.id));
});

test('商品图:按 id 的官方图,以及商品类记录自带的 photo', () => {
  assert.equal(goodsPictures('perks-aquaplus-c109-merch').length, 3);
  assert.deepEqual(goodsPictures('nope'), []);
  const e = { ...parseDataset(snapshot).events[0], id: 'perks-nikke-c109-goods', character: '活动', state: 'confirmed', photo: 'https://pbs.twimg.com/media/a.jpg', photoLabel: '物贩图' };
  assert.deepEqual(eventProductPicture(e), ['物贩图', 'https://pbs.twimg.com/media/a.jpg']);
  assert.equal(eventProductPicture({ ...e, id: 'perks-other' }), null);
  assert.equal(eventProductPicture({ ...e, photo: '' }), null);
  assert.equal(eventProductPicture({ ...e, state: 'cancelled' }), null);
});
