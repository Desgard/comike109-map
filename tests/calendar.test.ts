import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { buildCalendarEvent, type CalendarWords, parseAdded, parseReminder, parseSlot, pickCalendar, publishedSlots, slotKey, slotLabel, slotRange, splitSlots, stageOf, withAdded, withoutAdded } from '../src/lib/calendar';
import { parseDataset } from '../src/lib/model';
import type { EventRecord } from '../src/lib/types';

const data = parseDataset(snapshot);
const byId = (id: string) => data.events.find((e) => e.id === id)!;
const words: CalendarWords = { coser: 'Coser', role: '角色', stage: '舞台', place: '位置', booth: '摊号', time: '时间', photo: '图片链接', map: '地图', announcement: '公告', source: '来源', disclaimer: '非官方导览,以官方公告为准' };
const base = { slot: '29 12:00-12:30', placeName: 'アイマリンプロジェクト++', zone: '西 4 馆', role: 'アイマリン', words, mapUrl: 'https://maps.example/x', reminder: 15 as const };

test('时段解析:合法与非法', () => {
  assert.deepEqual(parseSlot('29 12:00-12:30'), { day: '29', startHour: 12, startMinute: 0, endHour: 12, endMinute: 30 });
  assert.equal(parseSlot('31 9:05-10:00')?.startHour, 9);
  for (const bad of ['', '29', '28 12:00-13:00', '32 12:00-13:00', '29 12:00', '29 25:00-26:00', '29 12:60-13:00', '29 13:00-12:00', '29 12:00-12:00', '29 12:00–12:30']) assert.equal(parseSlot(bad), null, bad);
});

test('日本时间换算:与设备时区无关', () => {
  const r = slotRange('29 12:00-12:30')!;
  assert.equal(r.start.toISOString(), '2026-12-29T03:00:00.000Z');
  assert.equal(r.end.toISOString(), '2026-12-29T03:30:00.000Z');
  // 早上 8 点(JST)是前一天的 UTC 23 点
  assert.equal(slotRange('30 08:00-09:00')!.start.toISOString(), '2026-12-29T23:00:00.000Z');
  assert.equal(slotRange('31 23:00-23:30')!.end.toISOString(), '2026-12-31T14:30:00.000Z');
  assert.equal(slotRange('bad'), null);
  assert.equal(slotLabel('29 9:05-10:00'), '12/29 09:05–10:00');
});

test('已公布时段:快照里各类记录', () => {
  assert.deepEqual(publishedSlots(byId('im-ayu'), '29'), ['29 12:00-12:30', '29 14:30-15:00', '29 16:00-16:30']);
  assert.equal(publishedSlots(byId('im-ayu')).length, 5);
  assert.deepEqual(publishedSlots(byId('im-ayu'), '30'), []);
  // 官方拍摄区是开放时间不是出演,不给按钮
  assert.deepEqual(publishedSlots(byId('east-area')), []);
  assert.ok(publishedSlots(byId('perks-sanyo-seagirls-stage')).length);
  assert.deepEqual(publishedSlots({ ...byId('im-ayu'), state: 'cancelled' }), []);
  assert.deepEqual(publishedSlots({ ...byId('im-ayu'), slots: ['29 12:00-12:30', '29 12:00-12:30', '29 待定'] }), ['29 12:00-12:30']);
  assert.deepEqual(publishedSlots({ ...byId('im-ayu'), slots: [] }), []);
});

test('舞台:出场顺序分组优先,名称写明舞台的活动次之', () => {
  const ordered: EventRecord = { ...byId('im-ayu'), notes: '【出场顺序】29 | 3 | メインステージ' };
  assert.equal(stageOf(ordered, '29 12:00-12:30'), 'メインステージ');
  assert.equal(stageOf(ordered, '30 12:00-12:30'), '');
  assert.equal(stageOf(byId('perks-sanyo-seagirls-stage'), '29 12:30-13:10'), 'SEAガールズ × 篠田利隆特别舞台');
  assert.equal(stageOf(byId('im-ayu'), '29 12:00-12:30'), '');
});

// 图片来源随线上数据更新而变,这里固定成 SANYO 官方图地址
const ayu = { ...byId('im-ayu'), photo: 'https://www.sanyobussan.co.jp/chokaigi2026/assets/img/cast.webp' };

test('事件字段:真实 Coser(あゆの)', () => {
  const draft = buildCalendarEvent({ ...base, event: ayu, platform: 'android' })!;
  assert.equal(draft.title, 'あゆの @ アイマリンプロジェクト++');
  assert.equal(draft.location, '東京ビッグサイト(東京国際展示場) 西 4 馆 #1422 · 東京都江東区有明3-11-1');
  assert.equal(draft.timeZone, 'Asia/Tokyo');
  assert.deepEqual(draft.alarms, [{ relativeOffset: -15 }]);
  assert.equal(draft.startDate.toISOString(), '2026-12-29T03:00:00.000Z');
  assert.equal(draft.url, undefined);
  const lines = draft.notes.split('\n');
  for (const prefix of ['Coser: あゆの', '角色: アイマリン', '位置: ', '摊号: 1422', '时间: 12/29 12:00–12:30 JST', '图片链接: https://www.sanyobussan.co.jp/', '地图: https://maps.example/x', '来源: コ咪ケ109']) assert.ok(lines.some((l) => l.startsWith(prefix)), prefix);
  assert.ok(!lines.some((l) => l.startsWith('舞台')), '没有舞台信息就不写');
  assert.equal(lines.at(-1), '非官方导览,以官方公告为准');
});

test('图片链接:iOS 放 url,Android 放 notes,没有图什么都不带,非 https 不收', () => {
  const ios = buildCalendarEvent({ ...base, event: ayu, platform: 'ios' })!;
  assert.match(ios.url ?? '', /^https:\/\/www\.sanyobussan\.co\.jp\//);
  assert.ok(!ios.notes.includes('图片链接'));
  const none = buildCalendarEvent({ ...base, event: { ...ayu, photo: '' }, platform: 'ios' })!;
  assert.equal(none.url, undefined);
  const android = buildCalendarEvent({ ...base, event: { ...ayu, photo: '' }, platform: 'android' })!;
  assert.ok(!android.notes.includes('图片链接'));
  const http = buildCalendarEvent({ ...base, event: { ...ayu, photo: 'http://x/y.png' }, platform: 'ios' })!;
  assert.equal(http.url, undefined);
});

test('舞台活动的标题含舞台,提醒可调,非法时段返回 null', () => {
  const e = byId('perks-sanyo-seagirls-stage');
  const draft = buildCalendarEvent({ ...base, event: e, slot: '29 12:30-13:10', platform: 'ios', reminder: 30 })!;
  assert.ok(draft.title.endsWith('@ SEAガールズ × 篠田利隆特别舞台'));
  assert.ok(draft.notes.includes('舞台: SEAガールズ'));
  assert.deepEqual(draft.alarms, [{ relativeOffset: -30 }]);
  assert.equal(buildCalendarEvent({ ...base, event: e, slot: '29 TBA', platform: 'ios' }), null);
});

test('提醒选项与已添加记录', () => {
  assert.equal(parseReminder('30'), 30);
  assert.equal(parseReminder('7'), 15);
  assert.equal(parseReminder(null), 15);
  assert.deepEqual(parseAdded('not json'), {});
  assert.deepEqual(parseAdded('[1]'), {});
  assert.deepEqual(parseAdded(JSON.stringify({ a: { eventId: '1', calendarId: 'c' }, b: { eventId: 1 }, c: null })), { a: { eventId: '1', calendarId: 'c' } });
  const e = byId('im-ayu');
  const slots = publishedSlots(e, '29');
  let added = withAdded({}, slotKey(e, slots[0]), { eventId: '9', calendarId: 'c' });
  assert.deepEqual(splitSlots(e, slots, added), { done: [slots[0]], todo: slots.slice(1) });
  added = withoutAdded(added, [slotKey(e, slots[0])]);
  assert.deepEqual(splitSlots(e, slots, added).done, []);
});

test('选日历:优先主日历,跳过只读', () => {
  assert.equal(pickCalendar([{ id: 'a', allowsModifications: false, isPrimary: true }, { id: 'b', allowsModifications: true }, { id: 'c', allowsModifications: true, isPrimary: true }])?.id, 'c');
  assert.equal(pickCalendar([{ id: 'a', allowsModifications: false }, { id: 'b', allowsModifications: true }])?.id, 'b');
  assert.equal(pickCalendar([{ id: 'a', allowsModifications: false }]), undefined);
});
