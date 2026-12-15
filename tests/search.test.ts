import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { buildPlaces, parseDataset } from '../src/lib/model';
import { accountsFor, platformFor, portraitOf, profileIndex, profileKeyFor, profileMatches } from '../src/lib/profiles';
import { filterPlaces, personKeys, placeKeys, sortBoothsByCosers, sortBy, sortProfiles, suggest } from '../src/lib/search';
import { site } from '../src/lib/site';
import { fold, rankSearch, romanize } from '../src/lib/text';

const places = buildPlaces(parseDataset(snapshot).events);
const none = { day: '', region: '', content: '', query: '' } as const;
const booths = (query: string) => filterPlaces(places, { ...none, query }).map((p) => p.booth);

test('假名归一、罗马字和拼写容错', () => {
  assert.equal(fold('エレン・ジョー'), fold('えれん じょー'));
  assert.equal(romanize('いおりもえ'), 'iorimoe');
  assert.equal(romanize('しゃっちょ'), 'shatcho');
  assert.ok(rankSearch('nikke', ['nikke']) > rankSearch('nikke', ['nikkesomething']));
  assert.ok(rankSearch('nikkw', ['nikke']), '错一个字母');
  assert.equal(rankSearch('abc', ['nikke']), 0);
});

test('中日英别名都能搜到展台', () => {
  for (const q of ['NIKKE', '胜利女神', '勝利女神', 'にけ']) assert.ok(booths(q).includes('2641'), q);
  assert.ok(booths('蔚蓝档案').includes('1111'));
  assert.ok(booths('iori moe').includes('1111'));
  assert.ok(booths('伊织萌').includes('1111'));
  assert.ok(booths('ellen').includes('2621'), '角色英文名');
  assert.equal(booths('zzzzqqqq').length, 0);
});

test('搜索联想带类别,最多 10 条', () => {
  const found = suggest(places, '伊织萌');
  assert.ok(found.length && found.length <= 10);
  assert.ok(found.some((s) => s.kind === 'coser' && s.label === '伊織もえ'));
  assert.ok(suggest(places, 'nikke').some((s) => s.kind === 'booth'));
  assert.ok(suggest(places, 'ellen').some((s) => s.kind === 'role'));
  assert.deepEqual(suggest(places, '  '), []);
});

test('A–Z 和五十音排序,没有读音的排末尾', () => {
  const corp = places.filter((p) => p.kind === 'corp');
  const az = sortBy(corp, placeKeys, 'az').map((p) => placeKeys(p)[0]).filter(Boolean);
  assert.deepEqual(az, [...az].sort(new Intl.Collator('en', { sensitivity: 'base', numeric: true }).compare));
  const readings = sortBy(corp, placeKeys, 'kana').map((p) => !!placeKeys(p)[1]);
  assert.deepEqual(readings, [...readings].sort((a, b) => Number(b) - Number(a)));
  assert.equal(personKeys('伊織もえ')[0], 'iorimoe');
});

test('Coser 名单:每人一份,覆盖来源页主页名单', () => {
  const { all, byEvent } = profileIndex(places);
  const list = sortProfiles([...all.values()], 'az');
  assert.equal(list.length, all.size);
  assert.equal(new Set(list.map((p) => p.key)).size, list.length);
  for (const [name] of site.watch) assert.ok(profileKeyFor(places, { coser: name }), name);
  assert.ok([...byEvent.values()].every((k) => all.has(k)));
  assert.ok(!list.some((p) => /待公布|官方拍摄区/.test(p.name)));
  assert.ok(list.some((p) => portraitOf(p)));
});

test('资料页账号只收 https 的个人主页并带核实来源', () => {
  const moe = profileIndex(places).all.get(profileKeyFor(places, { coser: '伊織もえ' })!)!;
  const accounts = accountsFor(moe);
  assert.equal(accounts[0].label, 'X');
  assert.ok(accounts.every((a) => a.url.startsWith('https://') && !a.url.includes('?')));
  assert.equal(new Set(accounts.map((a) => a.url.toLowerCase())).size, accounts.length);
  assert.ok(accounts.some((a) => a.source));
  assert.equal(platformFor('http://x.com/abc'), '');
  assert.equal(platformFor('https://x.com/abc/status/1'), '');
  assert.ok(profileMatches(moe, 'iorimoe'));
  assert.ok(!profileMatches(moe, 'qqqqqq'));
});

test('站主社交链接', () => {
  assert.equal(site.ownerLinks.length, 3);
  assert.ok(site.ownerLinks.every(([, url]) => url.startsWith('https://')));
});

test('展台默认排序:Coser 多者在前,同数按展台号升序,无展台号最后,遵循日期筛选', () => {
  const mk = (booth: string, coser: string[], date = '29') =>
    ({
      id: `x${booth}-${coser.length}`, hall: 'west4', booth, name: booth, kind: 'corp',
      entries: coser.map((c, i) => ({ id: `${booth}${i}`, hall: 'west4', booth, brand: booth, coser: c, character: 'k', dates: [date], slots: [], state: 'confirmed', photo: '' })),
    }) as unknown as Parameters<typeof sortBoothsByCosers>[0][number];
  const list = [mk('2621', ['a']), mk('', ['b']), mk('1161', ['c']), mk('3001', ['d', 'e', 'f']), mk('1111', []), mk('1500', ['g', 'h'], '30')];
  assert.deepEqual(sortBoothsByCosers(list, '').map((p) => p.booth), ['3001', '1500', '1161', '2621', '', '1111']);
  // 选 12/30 只有 1500 有人;其余同为 0,按展台号升序、无展台号最后
  assert.deepEqual(sortBoothsByCosers(list, '30').map((p) => p.booth), ['1500', '1111', '1161', '2621', '3001', '']);
});
