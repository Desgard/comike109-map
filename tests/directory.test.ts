import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { circleGroups, circleLocation, circleMarkLabel } from '../src/lib/circle';
import { boothClass, circleBoothOptions, countryOptions, emptyRoster, filterRoster, sortRoster, UNKNOWN_COUNTRY } from '../src/lib/directory';
import { boothFlags, buildPlaces, parseDataset, timing } from '../src/lib/model';
import { circleMenus, publishedOrder, visibleNotes } from '../src/lib/notes';
import { displayPerson, formatFollowers, nationalityOf, personMeta, profileIndex, profileMatches, topFollowers } from '../src/lib/profiles';
import { STRINGS } from '../src/lib/i18n';
import type { EventRecord } from '../src/lib/types';

const data = parseDataset(snapshot);
const places = buildPlaces(data.events);
const profiles = [...profileIndex(places).all.values()];
const byName = (name: string) => profiles.find((p) => p.name === name)!;

const event = (patch: Partial<EventRecord>): EventRecord => ({
  id: 'x', hall: 'circle', booth: '', brand: '', coser: '甲', character: '', state: 'confirmed', notes: '', source: '', profile: '', reference: '',
  photo: '', characterImage: '', photoLabel: '', characterImageLabel: '', dates: ['30'], slots: [], updatedAt: '', ...patch,
});

test('出场顺序:只认已确认记录里格式正确的行,去重排序,备注里不再显示', () => {
  const e = event({ notes: '说明一行\n【出场顺序】30 | 3 | 第二场\n【出场顺序】29 | 12 | 第一场\n【出场顺序】29 | 12 | 第一场\n【出场顺序】31 | 0 | 坏行\n【出场顺序】28 | 1 | 坏日期' });
  assert.deepEqual(publishedOrder(e).map((o) => `${o.day}/${o.rank}/${o.group}`), ['29/12/第一场', '30/3/第二场']);
  assert.deepEqual(publishedOrder(e, '30').map((o) => o.rank), [3]);
  assert.equal(visibleNotes(e), '说明一行\n【出场顺序】31 | 0 | 坏行\n【出场顺序】28 | 1 | 坏日期');
  assert.deepEqual(publishedOrder({ ...e, state: 'pending' }), []);
});

test('出场顺序写进时间文字', () => {
  const e = event({ notes: '【出场顺序】30 | 3 | 第二场', slots: [] });
  assert.equal(timing(e, '30', STRINGS.zh), '第二场 · 第 3 位 · 时间待公布');
  assert.equal(timing(e, '', STRINGS.zh), '12/30 · 第二场 · 第 3 位 · 时间待公布');
  assert.equal(timing(event({ slots: ['30 10:00-11:00'], notes: '【出场顺序】30 | 3 | 第二场' }), '30', STRINGS.en), '12/30 10:00-11:00 · 第二场 · No. 3');
  assert.equal(timing(event({}), '30', STRINGS.zh), '12/30 · 时段待公布');
});

test('摊位品书只收 https 且不带账号的链接', () => {
  const e = event({ notes: '【摊位品书】新刊 | https://example.com/a\n【摊位品书】坏 | http://example.com/b\n【摊位品书】坏 | https://u:p@example.com/c\n普通行' });
  assert.deepEqual(circleMenus(e), [['新刊', 'https://example.com/a']]);
  assert.ok(data.events.some((x) => circleMenus(x).length), '数据里至少有一条品书');
});

test('X 粉丝数:取同一人最多的账号,没有记录排末尾,约数用绝对值', () => {
  assert.equal(formatFollowers(268308), '268.3K');
  assert.equal(formatFollowers(-1500), '1.5K');
  assert.equal(formatFollowers(800), '0.8K');
  const rows = sortRoster(profiles, 'popularity');
  const counts = rows.map((r) => topFollowers(r.profile));
  const firstMissing = counts.indexOf(-1);
  assert.ok(firstMissing > 0);
  assert.ok(counts.slice(firstMissing).every((n) => n === -1), '暂缺的全部在末尾');
  for (let i = 1; i < firstMissing; i++) assert.ok(counts[i - 1] >= counts[i]);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[firstMissing].rank, undefined);
});

test('国籍:有依据才标,默认不当成日本,冲突按未核实', () => {
  assert.equal(nationalityOf(byName('KITARO 绮太郎'))?.name, '中国');
  assert.equal(nationalityOf(byName('ヤンイ'))?.name, '韩国');
  const unknown = profiles.filter((p) => !nationalityOf(p));
  assert.ok(unknown.length > 10, '大多数人没有核实依据');
  const options = countryOptions(profiles);
  assert.ok(options.includes('韩国') && options.includes('中国'));
  const unverified = filterRoster(profiles, { ...emptyRoster, country: UNKNOWN_COUNTRY });
  assert.equal(unverified.length, unknown.length);
  assert.equal(filterRoster(profiles, { ...emptyRoster, country: '韩国' }).every((p) => nationalityOf(p)?.name === '韩国'), true);
});

test('韩国 Coser:显示韩文艺名,用韩文或拉丁名都搜得到', () => {
  assert.equal(displayPerson('ヤンイ'), '댱이 · DyangYi · 甜怡');
  assert.equal(displayPerson('えなこ'), 'えなこ');
  assert.ok(personMeta('ヤンイ')[1].split('|').includes('댱이'));
  const p = byName('ヤンイ');
  assert.ok(profileMatches(p, '댱이'));
  assert.ok(profileMatches(p, 'dyangyi'));
  assert.ok(profileMatches(p, '甜怡'));
  assert.ok(!profileMatches(byName('えなこ'), '댱이'));
});

test('名单筛选:类型、日期、同人摊位', () => {
  const circle = filterRoster(profiles, { ...emptyRoster, kind: 'circle' });
  const corp = filterRoster(profiles, { ...emptyRoster, kind: 'corporate' });
  assert.ok(circle.length > 5 && corp.length > 20);
  assert.ok(circle.every((p) => p.events.some((a) => boothClass(a.place) === 'circle' && a.event.state === 'confirmed')));
  const day2 = filterRoster(profiles, { ...emptyRoster, kind: 'circle', day: '30' });
  assert.ok(day2.length > 0 && day2.length <= circle.length);
  const options = circleBoothOptions(profiles, '30');
  assert.ok(options.length > 5);
  const one = filterRoster(profiles, { ...emptyRoster, day: '30', booth: options[0].id });
  assert.deepEqual(one.map((p) => p.name).sort(), [...options[0].people].sort());
  assert.equal(filterRoster(profiles, emptyRoster).length, profiles.length);
});

test('同人摊位号换算成底图位置', () => {
  const exact = circleLocation('西 と09b')!;
  assert.equal(exact.hall, 'west12');
  assert.equal(exact.exact, true);
  assert.deepEqual(exact.at, [333.2, 757.2]);
  assert.deepEqual(circleLocation('西1 む25ab'), { hall: 'west12', area: 'む', at: [180, 1071], exact: false }, '没有桌号坐标的区块只标区块');
  assert.equal(circleLocation('东 V04a'), null, '东馆没有底图坐标');
  assert.equal(circleLocation('南 s12')?.hall, 'south12');
  assert.equal(circleLocation('待公布'), null);
});

test('同人地图只含已核实的 12/30 记录,可搜摊号和名字', () => {
  const all = circleGroups(data.events, 'west12', '');
  assert.ok(all.length > 5);
  for (const g of all) assert.ok(g.rows.every((e) => e.hall === 'circle' && e.state === 'confirmed' && e.dates.includes('30')));
  assert.equal(circleGroups(data.events, 'west12', 'と09b').length >= 1, true);
  assert.equal(circleGroups(data.events, 'west12', 'akana88').length >= 1, true);
  assert.equal(circleGroups(data.events, 'west12', 'zzzz没有').length, 0);
  assert.equal(circleMarkLabel(circleGroups(data.events, 'west12', 'と09b')[0]), 'と09b');
});

test('展位标记:有 Coser、有活动、两者,按日期过滤', () => {
  const flags = places.filter((p) => p.kind === 'corp' && p.booth).map((p) => [p, boothFlags(p, '')] as const);
  const kinds = new Set(flags.map(([, f]) => f.feature));
  assert.ok(kinds.has('cos') && kinds.has('plain'));
  const withCos = flags.find(([, f]) => f.feature === 'cos' || f.feature === 'both')![0];
  const fake = { ...withCos, entries: [event({ id: 'perks-a', hall: 'west3', coser: '签名会', character: '活动', dates: ['29'] }), event({ id: 'perks-b', hall: 'west3', coser: '周边', character: '无料', dates: ['30'] })] };
  assert.equal(boothFlags(fake, '29').feature, 'event');
  assert.equal(boothFlags(fake, '29').gift, false);
  assert.equal(boothFlags(fake, '30').gift, true);
  assert.equal(boothFlags(fake, '30').feature, 'plain');
  assert.equal(boothFlags(fake, '').gift, true);
});
