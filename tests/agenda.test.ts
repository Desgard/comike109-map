import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agendaEntries, agendaGroups, AGENDA_FILTERS, hiddenKey, hideEntry, parseAgendaFilter, parseHidden, parseSessions, pruneHidden, pruneSessions, resolveSessions, revealGroup, savedSessionList, serializeHidden, serializeSessions, sessionKey, toggleSession } from '../src/lib/agenda';
import type { EventRecord, Place } from '../src/lib/types';

let n = 0;
const ev = (coser: string, slots: string[], extra: Partial<EventRecord> = {}): EventRecord => ({
  id: `e${++n}`, hall: 'west4', booth: 'W1', brand: '', coser, character: '', state: 'confirmed', notes: '', source: '', profile: '',
  reference: '', photo: '', characterImage: '', photoLabel: '', characterImageLabel: '', dates: [], slots, updatedAt: '', ...extra,
});
const place = (id: string, entries: EventRecord[]): Place => ({ id, hall: 'west4', booth: 'W1', name: id, original: '', entries } as unknown as Place);
const profile = (cosers: Record<string, [Place, EventRecord][]>) => new Map(Object.entries(cosers).map(([k, rows]) => [k, { events: rows.map(([p, e]) => ({ place: p, event: e })) }]));

const ea = ev('甲', ['29 10:00-10:30']);
const eb = ev('乙', ['29 10:30-11:00']);
const pa = place('A', [ea]);
const pb = place('B', [eb]);
const both = { places: [pa, pb], cosers: [], profiles: new Map(), day: '29' };

test('仅展台:来源为 place,按开始时间排序', () => {
  const r = agendaEntries({ ...both, places: [pb, pa] });
  assert.deepEqual(r.map((e) => [e.event.coser, e.sources]), [['甲', ['place']], ['乙', ['place']]]);
  assert.equal(r[0].start, '10:00');
  assert.equal(r[0].end, '10:30');
});

test('仅 Coser:收藏 Coser 不收藏展台也出现', () => {
  const r = agendaEntries({ places: [], cosers: [{ key: 'k1' }], profiles: profile({ k1: [[pa, ea]] }), day: '29' });
  assert.deepEqual(r.map((e) => e.sources), [['coser']]);
  assert.equal(r[0].place.id, 'A');
});

test('混合与筛选', () => {
  const input = { places: [pa], cosers: [{ key: 'k2' }], profiles: profile({ k2: [[pb, eb]] }), day: '29' };
  assert.equal(agendaEntries(input).length, 2);
  assert.deepEqual(agendaEntries({ ...input, filter: 'place' }).map((e) => e.event.coser), ['甲']);
  assert.deepEqual(agendaEntries({ ...input, filter: 'coser' }).map((e) => e.event.coser), ['乙']);
});

test('同一条同时关注展台和 Coser:只出现一次、双来源,两个筛选里都在', () => {
  const input = { places: [pa], cosers: [{ key: 'k1' }], profiles: profile({ k1: [[pa, ea]] }), day: '29' };
  const r = agendaEntries(input);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].sources, ['place', 'coser']);
  assert.equal(agendaEntries({ ...input, filter: 'place' }).length, 1);
  assert.equal(agendaEntries({ ...input, filter: 'coser' }).length, 1);
});

test('同一 Coser 收藏两次也不重复', () => {
  const r = agendaEntries({ places: [], cosers: [{ key: 'k1' }, { key: 'k1' }], profiles: profile({ k1: [[pa, ea], [pa, ea]] }), day: '29' });
  assert.equal(r.length, 1);
});

test('相邻不重叠:10:00-10:30 与 10:30-11:00 各自一组', () => {
  const g = agendaGroups(both);
  assert.equal(g.length, 2);
  assert.ok(g.every((x) => !x.conflict && x.entries.length === 1));
});

test('重叠合并成冲突组,组范围取最早开始到最晚结束', () => {
  const c = place('C', [ev('丙', ['29 10:15-10:45'])]);
  const g = agendaGroups({ ...both, places: [pa, c] });
  assert.equal(g.length, 1);
  assert.equal(g[0].conflict, true);
  assert.deepEqual([g[0].start, g[0].end, g[0].entries.length], ['10:00', '10:45', 2]);
});

test('链式重叠:A–B、B–C 重叠(A、C 不重叠)仍同组;之后相邻的单独成组', () => {
  const x = place('X', [ev('A', ['29 10:00-10:40']), ev('B', ['29 10:30-11:10']), ev('C', ['29 11:00-11:30']), ev('D', ['29 11:30-12:00'])]);
  const g = agendaGroups({ ...both, places: [x] });
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].entries.map((e) => e.event.coser), ['A', 'B', 'C']);
  assert.deepEqual([g[0].start, g[0].end, g[0].conflict], ['10:00', '11:30', true]);
  assert.equal(g[1].conflict, false);
});

test('一个长时段盖住后面几个短时段', () => {
  const x = place('X', [ev('长', ['29 10:00-12:00']), ev('短1', ['29 10:30-10:40']), ev('短2', ['29 11:30-11:40'])]);
  const g = agendaGroups({ ...both, places: [x] });
  assert.equal(g.length, 1);
  assert.equal(g[0].entries.length, 3);
});

test('跨日:只取当天;day 为空什么都没有', () => {
  const x = place('X', [ev('跨', ['29 10:00-10:30', '30 10:00-10:30'])]);
  assert.equal(agendaEntries({ ...both, places: [x], day: '30' }).length, 1);
  assert.equal(agendaEntries({ ...both, places: [x], day: '31' }).length, 0);
  assert.equal(agendaEntries({ ...both, places: [x], day: '' }).length, 0);
});

test('没有具体时段、已取消、坏时段的条目不进日程', () => {
  const x = place('X', [ev('无', []), ev('只有开始', ['29 10:00']), ev('倒置', ['29 11:00-10:00']), ev('取消', ['29 10:00-10:30'], { state: 'cancelled' })]);
  assert.equal(agendaEntries({ ...both, places: [x] }).length, 0);
});

test('收藏的 Coser 已不在数据里:不崩溃', () => {
  const r = agendaEntries({ places: [pa], cosers: [{ key: 'gone' }], profiles: new Map(), day: '29', filter: 'coser' });
  assert.deepEqual(r, []);
  assert.equal(agendaEntries({ places: [pa], cosers: [{ key: 'gone' }], profiles: new Map(), day: '29' }).length, 1);
});

test('筛选值解析', () => {
  assert.equal(parseAgendaFilter('coser'), 'coser');
  assert.equal(parseAgendaFilter('x'), 'all');
  assert.equal(parseAgendaFilter(null), 'all');
});

// —— 隐藏 / 小眼睛 ——
const cx = ev('丙', ['29 10:15-10:45']);
const pc = place('C', [cx]);
const kA = hiddenKey(ea.id, '29 10:00-10:30');
const kC = hiddenKey(cx.id, '29 10:15-10:45');
const conflictInput = { ...both, places: [pa, pc, place('D', [ev('丁', ['29 13:00-13:30'])])] };

test('隐藏单条:不改变分组,visible 少一条,hidden 计数', () => {
  const g = agendaGroups({ ...conflictInput, hidden: new Set([kA]) });
  assert.equal(g.length, 2);
  assert.equal(g[0].conflict, true);
  assert.deepEqual([g[0].entries.length, g[0].visible.length, g[0].hidden], [2, 1, 1]);
  assert.equal(g[0].visible[0].event.coser, '丙');
  assert.equal(g[1].hidden, 0);
});

test('冲突组全部隐藏:组仍在(时间范围、冲突标记不变),visible 为空', () => {
  const g = agendaGroups({ ...conflictInput, hidden: new Set([kA, kC]) });
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].start, g[0].end, g[0].conflict, g[0].visible.length, g[0].hidden], ['10:00', '10:45', true, 0, 2]);
});

test('无冲突单条隐藏后该时段仍保留一组', () => {
  const g = agendaGroups({ ...conflictInput, hidden: new Set([hiddenKey(conflictInput.places[2].entries[0].id, '29 13:00-13:30')]) });
  assert.equal(g[1].entries.length, 1);
  assert.equal(g[1].visible.length, 0);
});

test('小眼睛只恢复当前时段,其他时段的隐藏保留', () => {
  const dKey = hiddenKey(conflictInput.places[2].entries[0].id, '29 13:00-13:30');
  const hidden = new Set([kA, kC, dKey]);
  const g = agendaGroups({ ...conflictInput, hidden });
  const next = revealGroup(hidden, g[0]);
  assert.deepEqual([...next], [dKey]);
  assert.equal(hidden.size, 3, '不改原集合');
  assert.equal(agendaGroups({ ...conflictInput, hidden: next })[0].hidden, 0);
});

test('隐藏在各筛选档位下都生效(先筛选再隐藏),切档位不丢隐藏', () => {
  const input = { places: [pa], cosers: [{ key: 'k3' }], profiles: profile({ k3: [[pc, cx]] }), day: '29' };
  const hidden = hideEntry(new Set(), kC);
  assert.equal(agendaGroups({ ...input, filter: 'coser', hidden })[0].visible.length, 0);
  assert.equal(agendaGroups({ ...input, filter: 'place', hidden }).length, 1);
  const all = agendaGroups({ ...input, hidden });
  assert.deepEqual([all[0].entries.length, all[0].visible.length], [2, 1]);
});

test('隐藏集合序列化/反序列化,坏数据容错', () => {
  const s = new Set(['b|1', 'a|2']);
  assert.deepEqual([...parseHidden(serializeHidden(s))].sort(), ['a|2', 'b|1']);
  for (const bad of [null, undefined, '', '{', '{"a":1}', '123', 'null']) assert.equal(parseHidden(bad).size, 0, String(bad));
  assert.deepEqual([...parseHidden('["x",1,null,"",{"a":1},"y"]')], ['x', 'y']);
});

test('清理:数据里已不存在的事件 id 被丢掉,存在的保留(与是否收藏无关)', () => {
  const r = pruneHidden(new Set([kA, 'gone|29 10:00-10:30', 'gone']), [pa]);
  assert.deepEqual([...r], [kA]);
});

test('隐藏粒度是单个时段:同记录三个时段只隐藏被点的那个;新事件默认显示', () => {
  const three = ev('三段', ['29 10:30-12:00', '29 12:45-14:00', '29 14:45-17:00']);
  const input = { ...both, places: [place('M', [three])] };
  const hidden = hideEntry(new Set(), hiddenKey(three.id, '29 12:45-14:00'));
  const g = agendaGroups({ ...input, hidden });
  assert.equal(g.length, 3);
  assert.deepEqual(g.map((x) => x.hidden), [0, 1, 0]);
  assert.deepEqual(g.map((x) => x.visible.length), [1, 0, 1]);
  const next = revealGroup(hidden, g[1]);
  assert.equal(next.size, 0);
  assert.ok(agendaGroups({ ...input, hidden: next }).every((x) => x.hidden === 0));
  const fresh = ev('新', ['29 15:00-15:30']);
  assert.deepEqual(agendaGroups({ ...input, places: [...input.places, place('N', [fresh])], hidden }).map((x) => x.hidden), [0, 1, 0]); // 新事件与第三段重叠并入同组,仍显示
});

test('恢复只恢复该冲突组内的时段,同记录别处的隐藏保留', () => {
  const two = ev('两段', ['29 10:00-10:30', '29 14:00-14:30']);
  const input = { ...both, places: [place('M', [two]), pa] };
  const k1 = hiddenKey(two.id, '29 10:00-10:30');
  const k2 = hiddenKey(two.id, '29 14:00-14:30');
  const hidden = new Set([k1, k2, kA]);
  const g = agendaGroups({ ...input, hidden });
  assert.deepEqual(g.map((x) => [x.conflict, x.entries.length, x.hidden]), [[true, 2, 2], [false, 1, 1]]);
  assert.deepEqual([...revealGroup(hidden, g[0])], [k2]);
});

test('无时段条目的 key 就是记录 id;有时段为 记录id|时段', () => {
  assert.equal(hiddenKey('e9'), 'e9');
  assert.equal(hiddenKey('e9', ''), 'e9');
  assert.equal(hiddenKey('e9', '29 10:00-10:30'), 'e9|29 10:00-10:30');
  assert.equal(hiddenKey('e9', '29 10:00-10:30'), sessionKey('e9', '29 10:00-10:30'));
  assert.deepEqual([...pruneHidden(new Set(['gone']), [pa])], []);
});

// —— 收藏单个场次 ——
const multi = ev('丙', ['29 12:00-12:30', '29 15:00-15:30', '30 10:00-10:30']);
const pm = place('M', [multi]);
const sIn = (keys: string[], extra: Record<string, unknown> = {}) => ({ places: [], cosers: [], profiles: new Map(), day: '29', sessions: new Set(keys), allPlaces: [pa, pb, pm], ...extra });

test('仅收藏某一个场次:只出现那个时段,来源 session', () => {
  const r = agendaEntries(sIn([sessionKey(multi.id, '29 15:00-15:30')]));
  assert.deepEqual(r.map((e) => [e.start, e.sources]), [['15:00', ['session']]]);
  assert.equal(r[0].place.id, 'M');
  assert.equal(agendaEntries(sIn([sessionKey(multi.id, '29 15:00-15:30')], { day: '30' })).length, 0);
});

test('三种来源混合:同一事件+时段只出现一次,来源按 place/coser/session 顺序', () => {
  const input = sIn([sessionKey(ea.id, '29 10:00-10:30')], { places: [pa], cosers: [{ key: 'k1' }], profiles: profile({ k1: [[pa, ea]] }) });
  const r = agendaEntries(input);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].sources, ['place', 'coser', 'session']);
  for (const f of AGENDA_FILTERS) assert.equal(agendaEntries({ ...input, filter: f }).length, 1);
});

test('筛选四档:仅场次只留场次来源;全部包含场次', () => {
  const input = sIn([sessionKey(eb.id, '29 10:30-11:00')], { places: [pa] });
  assert.deepEqual(agendaEntries(input).map((e) => e.event.coser), ['甲', '乙']);
  assert.deepEqual(agendaEntries({ ...input, filter: 'session' }).map((e) => e.event.coser), ['乙']);
  assert.deepEqual(agendaEntries({ ...input, filter: 'place' }).map((e) => e.event.coser), ['甲']);
  assert.equal(agendaEntries({ ...input, filter: 'coser' }).length, 0);
});

test('筛选值兼容:旧值照常,新值 session 可读,未知回默认 all', () => {
  for (const v of ['all', 'place', 'coser']) assert.equal(parseAgendaFilter(v), v);
  assert.equal(parseAgendaFilter('session'), 'session');
  assert.equal(parseAgendaFilter('x'), 'all');
  assert.equal(parseAgendaFilter(null), 'all');
});

test('场次对应的事件已不存在/已取消/时段已改:容忍并可清理', () => {
  const gone = sessionKey('nope', '29 10:00-10:30');
  const old = sessionKey(multi.id, '29 09:00-09:30');
  const live = sessionKey(multi.id, '29 12:00-12:30');
  const keys = new Set([gone, old, live]);
  assert.deepEqual(resolveSessions(keys, [pm]).map((r) => r.key), [live]);
  assert.equal(agendaEntries(sIn([gone, old])).length, 0);
  assert.deepEqual([...pruneSessions(keys, [pm])], [live]);
  const cancelled = place('C', [ev('丁', ['29 10:00-10:30'], { state: 'cancelled' })]);
  assert.equal(resolveSessions(new Set([sessionKey(cancelled.entries[0].id, '29 10:00-10:30')]), [cancelled]).length, 0);
});

test('场次与隐藏互不影响:隐藏的场次仍在组里,visible 不含', () => {
  const k = sessionKey(ea.id, '29 10:00-10:30');
  const g = agendaGroups({ ...sIn([k]), hidden: new Set([kA]) });
  assert.equal(g[0].entries.length, 1);
  assert.equal(g[0].visible.length, 0);
  assert.equal(g[0].hidden, 1);
});

test('场次冲突组:与展台演出重叠合并', () => {
  const clash = ev('戊', ['29 10:15-10:45']);
  const pc = place('K', [clash]);
  const g = agendaGroups({ ...sIn([sessionKey(clash.id, '29 10:15-10:45')], { places: [pa], allPlaces: [pc] }) });
  assert.equal(g.length, 1);
  assert.equal(g[0].conflict, true);
});

test('场次存取:坏数据忽略,切换、序列化往返,列表按日期时间排序', () => {
  assert.equal(parseSessions('{bad').size, 0);
  assert.equal(parseSessions(null).size, 0);
  assert.deepEqual([...parseSessions('["a",1,"",null,"b"]')], ['a', 'b']);
  const s1 = toggleSession(new Set(), 'x');
  assert.ok(s1.has('x'));
  assert.ok(!toggleSession(s1, 'x').has('x'));
  assert.deepEqual([...parseSessions(serializeSessions(new Set(['b', 'a'])))], ['a', 'b']);
  const list = savedSessionList(new Set([sessionKey(multi.id, '30 10:00-10:30'), sessionKey(multi.id, '29 15:00-15:30'), sessionKey(multi.id, '29 12:00-12:30')]), [pm]);
  assert.deepEqual(list.map((r) => `${r.day} ${r.start}`), ['29 12:00', '29 15:00', '30 10:00']);
});
