// 「添加至系统日历」的纯逻辑:时段解析、日本时间换算、事件字段生成、已添加记录。
// 不碰原生模块,tests/calendar.test.ts 覆盖;写日历的原生调用在 state/calendar.ts。
import { isActiveState, isCatalog, isPerk, isPin, isProgram, safeUrl } from './model';
import { publishedOrder } from './notes';
import type { EventRecord } from './types';

/** 活动年份与时区:一律按日本时间,不跟随手机时区。 */
export const EVENT_YEAR = 2026;
export const EVENT_MONTH = 12;
export const TIME_ZONE = 'Asia/Tokyo';
const JST_HOURS = 9;

export const VENUE_NAME = '東京ビッグサイト(東京国際展示場)';
export const VENUE_ADDRESS = '東京都江東区有明3-11-1';
export const APP_NAME = 'コ米ケ109';

export const REMINDER_CHOICES = [5, 15, 30] as const;
export type ReminderMinutes = (typeof REMINDER_CHOICES)[number];
export const DEFAULT_REMINDER: ReminderMinutes = 15;

export const parseReminder = (value: unknown): ReminderMinutes =>
  (REMINDER_CHOICES as readonly number[]).includes(Number(value)) ? (Number(value) as ReminderMinutes) : DEFAULT_REMINDER;

export interface SlotTime {
  day: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
}

/** 「29 12:00-12:30」→ 结构;日期不在 29–31、时间非法或结束不晚于开始,都当作未公布。 */
export function parseSlot(slot: string): SlotTime | null {
  const m = /^(29|30|31) (\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(slot.trim());
  if (!m) return null;
  const [startHour, startMinute, endHour, endMinute] = m.slice(2).map(Number);
  if (startHour > 23 || endHour > 23 || startMinute > 59 || endMinute > 59) return null;
  if (endHour * 60 + endMinute <= startHour * 60 + startMinute) return null;
  return { day: m[1], startHour, startMinute, endHour, endMinute };
}

/** 日本时间墙钟时间 → 绝对时刻(UTC 毫秒),与设备时区无关。 */
const jst = (day: string, hour: number, minute: number) => new Date(Date.UTC(EVENT_YEAR, EVENT_MONTH - 1, Number(day), hour - JST_HOURS, minute));

export function slotRange(slot: string): { start: Date; end: Date } | null {
  const s = parseSlot(slot);
  return s ? { start: jst(s.day, s.startHour, s.startMinute), end: jst(s.day, s.endHour, s.endMinute) } : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const slotLabel = (slot: string) => {
  const s = parseSlot(slot);
  return s ? `12/${s.day} ${pad(s.startHour)}:${pad(s.startMinute)}–${pad(s.endHour)}:${pad(s.endMinute)}` : slot;
};

/** 这条记录能不能加日历:已确认、不是占位/地图点/名录、有具体时段。 */
export const isCalendarEligible = (e: EventRecord) =>
  e.state === 'confirmed' && isActiveState(e) && !isPin(e) && !isCatalog(e) && (isPerk(e) || !isProgram(e));

/** 已公布的完整时段(日期+开始+结束),去重排序;day 为空取三天。 */
export function publishedSlots(e: EventRecord, day = ''): string[] {
  if (!isCalendarEligible(e)) return [];
  return [...new Set(e.slots)].filter((s) => parseSlot(s) && (!day || s.startsWith(day + ' '))).sort();
}

export const slotKey = (e: EventRecord, slot: string) => `${e.id}|${slot}`;

/** 舞台:优先用已公布出场顺序里的分组名,其次名称里写明舞台的活动;没有就不写。 */
export function stageOf(e: EventRecord, slot: string): string {
  const day = parseSlot(slot)?.day ?? '';
  const group = publishedOrder(e, day)[0]?.group;
  if (group) return group;
  return /舞台|ステージ|stage/i.test(e.coser) ? e.coser : '';
}

/** 事件字段里要用到的、已本地化的文字。 */
export interface CalendarWords {
  coser: string;
  role: string;
  stage: string;
  place: string;
  booth: string;
  time: string;
  photo: string;
  map: string;
  announcement: string;
  source: string;
  disclaimer: string;
}

export interface CalendarInput {
  event: EventRecord;
  slot: string;
  /** 已本地化的展台名、馆名、角色名 */
  placeName: string;
  zone: string;
  role: string;
  words: CalendarWords;
  platform: 'ios' | 'android';
  mapUrl: string;
  reminder: ReminderMinutes;
}

export interface CalendarEventDraft {
  title: string;
  location: string;
  notes: string;
  /** 只有 iOS 会放(Coser 图片链接);系统日历不能内嵌图片 */
  url?: string;
  startDate: Date;
  endDate: Date;
  timeZone: string;
  alarms: { relativeOffset: number }[];
}

export function buildCalendarEvent(input: CalendarInput): CalendarEventDraft | null {
  const { event: e, slot, words, platform } = input;
  const range = slotRange(slot);
  if (!range) return null;
  const stage = stageOf(e, slot);
  const photo = safeUrl(e.photo);
  const where = [input.zone, e.booth && `#${e.booth}`].filter(Boolean).join(' ');
  const venue = `${VENUE_NAME} ${where}`.trim();
  const lines = [
    `${words.coser}: ${e.coser}`,
    input.role && `${words.role}: ${input.role}`,
    stage && `${words.stage}: ${stage}`,
    `${words.place}: ${venue} · ${input.placeName}`,
    e.booth && `${words.booth}: ${e.booth}`,
    `${words.time}: ${slotLabel(slot)} JST`,
    photo && platform === 'android' && `${words.photo}: ${photo}`,
    `${words.map}: ${input.mapUrl}`,
    safeUrl(e.source) && `${words.announcement}: ${safeUrl(e.source)}`,
    `${words.source}: ${APP_NAME}`,
    words.disclaimer,
  ];
  return {
    title: `${e.coser} @ ${stage || input.placeName}`,
    location: `${venue} · ${VENUE_ADDRESS}`,
    notes: lines.filter(Boolean).join('\n'),
    url: platform === 'ios' && photo ? photo : undefined,
    startDate: range.start,
    endDate: range.end,
    timeZone: TIME_ZONE,
    alarms: [{ relativeOffset: -input.reminder }],
  };
}

// —— 已添加记录:slotKey → 系统里的事件 id(只存本机) ——
export interface AddedRecord {
  eventId: string;
  calendarId: string;
}
export type AddedMap = Record<string, AddedRecord>;

export function parseAdded(text: string | null | undefined): AddedMap {
  try {
    const raw = JSON.parse(text ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: AddedMap = {};
    for (const [key, value] of Object.entries(raw)) {
      const v = value as Partial<AddedRecord> | null;
      if (v && typeof v.eventId === 'string' && v.eventId && typeof v.calendarId === 'string') out[key] = { eventId: v.eventId, calendarId: v.calendarId };
    }
    return out;
  } catch {
    return {};
  }
}

export const withAdded = (map: AddedMap, key: string, record: AddedRecord): AddedMap => ({ ...map, [key]: record });
export function withoutAdded(map: AddedMap, keys: string[]): AddedMap {
  const next = { ...map };
  for (const k of keys) delete next[k];
  return next;
}

/** 把时段分成已添加和待添加两组。 */
export function splitSlots(e: EventRecord, slots: string[], added: AddedMap) {
  return { done: slots.filter((s) => added[slotKey(e, s)]), todo: slots.filter((s) => !added[slotKey(e, s)]) };
}

/** 可写日历里挑一个:优先本机/账户的主日历,其次第一个可写的。 */
export interface CalendarLike {
  id: string;
  allowsModifications: boolean;
  isPrimary?: boolean;
  source?: { isLocalAccount?: boolean; type?: string } | null;
}
export function pickCalendar<T extends CalendarLike>(list: T[]): T | undefined {
  const writable = list.filter((c) => c.allowsModifications);
  return writable.find((c) => c.isPrimary) ?? writable[0];
}
