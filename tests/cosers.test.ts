import assert from 'node:assert/strict';
import { test } from 'node:test';
import cosersSnapshot from '../src/data/cosers.json';
import snapshot from '../src/data/snapshot.json';
import { castItems, groupCasts } from '../src/lib/castCards';
import { acceptsCosers, parseCosers, sameCosers } from '../src/lib/cosers';
import { buildPlaces, parseDataset } from '../src/lib/model';
import { accountsFor, bindDirectory, followerCount, followerSummary, portraitsFor, profileIndex, profileKeyFor, topFollowers } from '../src/lib/profiles';
import { site } from '../src/lib/site';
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

const IMG = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/portrait-x/43___karen-3302e6a458d3.webp';
const withPhoto = (name: string, handles: string[], ids: string[], photo?: unknown, extra: object = {}) => ({ ...person(name, handles, ids), photo, ...extra });

test('保留 photo / photoLabel / photoSource;旧数据没有也正常;非 https 与非法值被丢弃', () => {
  const d = parseCosers(feed([
    withPhoto('A', ['a'], [], IMG, { photoLabel: '本人公开单人 COS 照', photoSource: 'https://x.com/a/status/1' }),
    person('Old'),
    withPhoto('Http', [], [], 'http://example.com/a.webp', { photoLabel: 'x', photoSource: 'https://x.com/h' }),
    withPhoto('Js', [], [], 'javascript:alert(1)'),
    withPhoto('Num', [], [], 5),
    withPhoto('BadSource', [], [], IMG, { photoSource: 'http://x.com/s' }),
  ]));
  const by = Object.fromEntries(d.people.map((p) => [p.name, p]));
  assert.equal(by.A.photo, IMG);
  assert.equal(by.A.photoLabel, '本人公开单人 COS 照');
  assert.equal(by.A.photoSource, 'https://x.com/a/status/1');
  assert.equal('photo' in by.Old, false);
  for (const n of ['Http', 'Js', 'Num']) assert.deepEqual(Object.keys(by[n]).sort(), ['appearanceEventIds', 'name', 'xAccounts']);
  assert.equal(by.BadSource.photo, IMG);
  assert.equal(by.BadSource.photoSource, undefined);
  // xAccounts 不会被当图片
  assert.equal(by.Old.photo, undefined);
});

test('同一 eventsUpdated 下仅照片变化也算变化', () => {
  const a = parseCosers(feed([withPhoto('A', ['a'], [], IMG)]));
  assert.equal(sameCosers(a, parseCosers(feed([withPhoto('A', ['a'], [], IMG)]))), true);
  assert.equal(sameCosers(a, parseCosers(feed([withPhoto('A', ['a'], [], IMG.replace('3302', '9999'))]))), false);
  assert.equal(sameCosers(a, parseCosers(feed([withPhoto('A', ['a'], [], IMG, { photoLabel: 'n' })]))), false);
  assert.equal(sameCosers(a, parseCosers(feed([withPhoto('A', ['a'], [], IMG, { photoSource: 'https://x.com/a/status/2' })]))), false);
  assert.equal(sameCosers(a, parseCosers(feed([person('A', ['a'])]))), false);
});

test('缓存往返:写出带 schemaVersion: 1,读回经 parseCosers 内容不变', () => {
  const a = parseCosers(feed([withPhoto('A', ['a'], ['e1'], IMG, { photoLabel: 'L', photoSource: 'https://x.com/a/status/1' })]));
  const stored = JSON.stringify(a);
  assert.equal(JSON.parse(stored).schemaVersion, 1);
  const back = parseCosers(JSON.parse(stored));
  assert.equal(sameCosers(a, back), true);
  assert.deepEqual(back, a);
});

test('人物 photo 优先,同名不同账号不串图,名单/出演卡/详情取同一张', () => {
  const events = [ev({ id: 'e1', coser: 'あぷ', profile: x('apu0u0'), photo: 'https://e.example/group.jpg', photoLabel: '合图' })];
  const { all, places } = index(events, [withPhoto('あぷ', ['apcos__nya'], [], 'https://e.example/other.webp'), withPhoto('あぷ', ['apu0u0'], ['e1'], IMG, { photoLabel: 'L' })]);
  const mine = [...all.values()].find((p) => p.events.length && p.name === 'あぷ')!;
  const other = [...all.values()].find((p) => !p.events.length && p.name === 'あぷ')!;
  assert.equal(portraitsFor(mine)[0].url, IMG);
  assert.equal(portraitsFor(other)[0].url, 'https://e.example/other.webp');
  assert.ok(!portraitsFor(mine).some((p) => p.url.includes('group')), '合图不当头像');
  const cards = groupCasts(castItems(places, '', (e) => {
    const key = profileKeyFor(places, e);
    return key ? { key, photos: portraitsFor(all.get(key)!).map((p) => p.url) } : undefined;
  }), 'az');
  assert.equal(cards[0].photo, IMG);
});

test('无图条目不显示图:候选为空,出演卡不拿事件海报兜底', () => {
  const { all, places } = index([ev({ id: 'e1', coser: 'N', photo: 'https://e.example/poster.jpg', photoLabel: '海报' })], [person('N', ['n_x'], ['e1'])]);
  assert.deepEqual(portraitsFor(all.get('n')!), []);
  const cards = groupCasts(castItems(places, '', (e) => ({ key: profileKeyFor(places, e), photos: [] })), 'az');
  assert.equal(cards[0].photo, '');
  assert.deepEqual(cards[0].photos, []);
});

test('内置名录:飴乃かれん 有示例 WebP,并关联原摊位', () => {
  const d = parseCosers(cosersSnapshot);
  const karen = d.people.find((p) => p.xAccounts.some((u) => u.toLowerCase().endsWith('/43___karen')))!;
  assert.equal(karen.photo, IMG);
  assert.ok(karen.appearanceEventIds.length > 0);
  const photos = d.people.filter((p) => p.photo).length;
  console.log(`头像 ${photos}/${d.people.length}`);
});

const booth = (id: string, date: string, boothCode: string, extra: object = {}) => ({ id, date, boothCode, circleName: 'えなこみゅ', hall: 'w1', ...extra });
const withBooths = (ids: unknown, circleBooths: unknown[]) => ({ ...feed([{ ...person('A', ['a_cos']), circleBoothIds: ids }]), circleBooths });

test('人物的同人摊位:按 circleBoothIds 取日期/桌号/馆/社团,坏值和查不到的 id 丢弃', () => {
  const d = parseCosers(withBooths(['circle:1', 'circle:2', 'circle:3', 'circle:4', 'circle:404'], [
    booth('circle:1', '2026-12-30', 'め21b'),
    booth('circle:2', '2026-12-29', 'm07b', { hall: 'mars', circleName: undefined }),
    booth('circle:3', '2027-01-01', 'め21a'),
    booth('circle:4', '2026-12-30', '<script>'),
  ]));
  assert.deepEqual(d.people[0].booths, [['30', 'め21b', 'w1', 'えなこみゅ'], ['29', 'm07b', '', '']]);
});

test('人物的同人摊位:旧接口/旧缓存没有这一项时不带 booths;缓存往返不变', () => {
  assert.equal('booths' in parseCosers(feed([person('A')])).people[0], false);
  assert.equal('booths' in parseCosers(withBooths(['circle:1'], [])).people[0], false);
  assert.equal('booths' in parseCosers(feed([{ ...person('A'), booths: 'bad' }])).people[0], false);
  const a = parseCosers(withBooths(['circle:1'], [booth('circle:1', '2026-12-30', 'め21b')]));
  assert.deepEqual(parseCosers(JSON.parse(JSON.stringify(a))), a);
});

test('同一 eventsUpdated 的旧版本缓存不盖掉带摊位的名录,更新的仍接受', () => {
  const rich = parseCosers(withBooths(['circle:1'], [booth('circle:1', '2026-12-30', 'め21b')]));
  assert.equal(acceptsCosers(parseCosers(feed([person('A', ['a_cos'])])), rich), false);
  assert.equal(acceptsCosers(parseCosers(feed([person('A', ['a_cos'])], '2026-12-15T09:00:00Z')), rich), true);
  assert.equal(acceptsCosers(rich, parseCosers(feed([person('A', ['a_cos'])]))), true);
});

test('资料页上的同人摊位:跨天、多桌分别保留并排序,不产生出演;同名不同账号不串', () => {
  const feedWith = {
    ...feed([{ ...person('あぷ', ['apcos__nya']), circleBoothIds: ['circle:2', 'circle:1', 'circle:3', 'circle:1'] }, person('あぷ', ['apu0u0'], ['e1'])]),
    circleBooths: [booth('circle:1', '2026-12-29', 'め21a'), booth('circle:2', '2026-12-30', 'め21b'), booth('circle:3', '2026-12-30', 'め21a')],
  };
  const places = bindDirectory(buildPlaces([ev({ id: 'e1', coser: 'あぷ', profile: x('apu0u0') })]), parseCosers(feedWith));
  const people = [...profileIndex(places).all.values()].filter((p) => p.name === 'あぷ');
  const linked = people.find((p) => !p.events.length)!;
  assert.deepEqual(linked.booths?.map((b) => `${b[0]} ${b[1]}`), ['29 め21a', '30 め21a', '30 め21b']);
  assert.equal(people.find((p) => p.events.length)!.booths, undefined);
});

const withFollowers = (name: string, handles: string[], followersX?: unknown) => ({ ...person(name, handles), followersX });
const summaryOf = (people: unknown[], name: string) => {
  const p = [...index([], people).all.values()].find((x) => x.name === name)!;
  return { p, summary: followerSummary(p), top: topFollowers(p) };
};

test('followersX:只收非零整数,缓存往返不变', () => {
  const d = parseCosers(feed([withFollowers('A', ['a'], 1234), withFollowers('B', ['b'], -157000), withFollowers('C', ['c'], 0), withFollowers('D', ['d'], '99'), withFollowers('E', ['e'], 1.5), person('F')]));
  assert.deepEqual(d.people.map((p) => p.followersX), [1234, -157000, undefined, undefined, undefined, undefined]);
  assert.deepEqual(parseCosers(JSON.parse(JSON.stringify(d))), d);
});

test('followersX:名录优先于随包粉丝表,没有时回退随包,都没有则不显示标签', () => {
  const handle = Object.keys(site.xFollowers).find((h) => site.xFollowers[h] > 0)!;
  assert.deepEqual(summaryOf([withFollowers('ZZ优先', [handle], 42)], 'ZZ优先').summary, { count: 42, approx: false });
  assert.deepEqual(summaryOf([withFollowers('ZZ随包', [handle])], 'ZZ随包').summary, { count: site.xFollowers[handle], approx: false });
  const none = summaryOf([withFollowers('ZZ没有', ['zz_no_such_handle_109'])], 'ZZ没有');
  assert.equal(none.summary, null);
  assert.equal(none.top, -1);
});

test('followersX:负数是约数;单账号落到该账号,多账号不猜是哪一个', () => {
  const approx = summaryOf([withFollowers('ZZ约', ['zz_single_109'], -157000)], 'ZZ约');
  assert.deepEqual(approx.summary, { count: 157000, approx: true });
  assert.equal(approx.top, 157000);
  assert.equal(followerCount(approx.p, accountsFor(approx.p)[0]), -157000);
  const multi = summaryOf([withFollowers('ZZ多', ['zz_one_109', 'zz_two_109'], 5000)], 'ZZ多');
  assert.deepEqual(multi.summary, { count: 5000, approx: false });
  assert.ok(accountsFor(multi.p).every((a) => followerCount(multi.p, a) === null));
});

test('followersX:出演 Tab 默认排序按名录粉丝数从多到少,没有的排最后', () => {
  const events = ['lo', 'hi', 'none'].map((id) => ev({ id, coser: `ZZ${id}`, booth: id }));
  const person3 = (id: string, n?: number) => ({ ...person(`ZZ${id}`, [`zz_${id}_109`], [id]), followersX: n });
  const { places, all } = index(events, [person3('lo', 100), person3('hi', -90000), person3('none')]);
  const cards = groupCasts(
    castItems(places, '', (e) => { const key = profileKeyFor(places, e)!; return { key, name: all.get(key)!.name }; }),
    'followers',
    (c) => followerSummary(all.get(c.profileKey!)!)?.count ?? 0,
  );
  assert.deepEqual(cards.map((c) => c.name), ['ZZhi', 'ZZlo', 'ZZnone']);
});
