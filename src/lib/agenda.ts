// 收藏页「日程」的聚合:收藏的展台 + 收藏的 Coser → 当天已公布的具体时段,
// 重叠的演出合并成冲突组,每条标明因为关注了展台还是 Coser。纯函数,tests/agenda.test.ts 覆盖。
import { parseSlot } from './calendar';
import { isActiveState } from './model';
import type { Appearance } from './profiles';
import type { EventRecord, Place } from './types';

export type AgendaSource = 'place' | 'coser' | 'session';
export type AgendaFilter = 'all' | 'place' | 'coser' | 'session';
export const AGENDA_FILTERS: AgendaFilter[] = ['all', 'place', 'coser', 'session'];
const SOURCE_ORDER: readonly AgendaSource[] = ['place', 'coser', 'session'];
export const DEFAULT_AGENDA_FILTER: AgendaFilter = 'all';

export const parseAgendaFilter = (value: unknown): AgendaFilter => (AGENDA_FILTERS as unknown[]).includes(value) ? (value as AgendaFilter) : DEFAULT_AGENDA_FILTER;

export interface AgendaEntry {
  /** 事件 id + 时段,同一条只出现一次 */
  key: string;
  slot: string;
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  event: EventRecord;
  place: Place;
  /** 因为关注了展台 / Coser / 单个场次而出现;同时满足的都有 */
  sources: AgendaSource[];
}

export interface AgendaGroup {
  key: string;
  /** 组的时间范围:最早开始 ~ 最晚结束 */
  start: string;
  end: string;
  /** 组内有 2 条以上互相(链式)重叠的演出 */
  conflict: boolean;
  /** 全部演出(分组按它算,隐藏不改变分组) */
  entries: AgendaEntry[];
  /** 没被隐藏、要显示的演出 */
  visible: AgendaEntry[];
  /** 已隐藏的演出数 */
  hidden: number;
}

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export interface AgendaInput {
  /** 收藏的展台 */
  places: readonly Place[];
  /** 收藏的 Coser(只用 key) */
  cosers: readonly { key: string }[];
  /** 资料页索引;收藏的 Coser 不在里面就跳过 */
  profiles: ReadonlyMap<string, { events: readonly Appearance[] }>;
  day: string;
  filter?: AgendaFilter;
  /** 收藏的单个场次(sessionKey);解析要用 allPlaces 里的事件,找不到的忽略 */
  sessions?: ReadonlySet<string>;
  allPlaces?: readonly Place[];
}

/** 当天有具体起止时段、没取消的条目(按事件+时段去重),带关注来源,按开始时间排序。 */
export function agendaEntries({ places, cosers, profiles, day, filter = DEFAULT_AGENDA_FILTER, sessions, allPlaces = [] }: AgendaInput): AgendaEntry[] {
  if (!day) return [];
  const found = new Map<string, AgendaEntry>();
  const add = (place: Place, event: EventRecord, source: AgendaSource, only?: string) => {
    if (!isActiveState(event)) return;
    for (const slot of new Set(event.slots)) {
      if (only !== undefined && slot !== only) continue;
      const s = parseSlot(slot);
      if (!s || s.day !== day) continue;
      const key = `${event.id}|${slot}`;
      const known = found.get(key);
      if (known) {
        if (!known.sources.includes(source)) known.sources.push(source);
        continue;
      }
      const startMin = s.startHour * 60 + s.startMinute;
      const endMin = s.endHour * 60 + s.endMinute;
      found.set(key, { key, slot, start: hhmm(startMin), end: hhmm(endMin), startMin, endMin, event, place, sources: [source] });
    }
  };
  for (const place of places) for (const e of place.entries) add(place, e, 'place');
  for (const c of cosers) for (const a of profiles.get(c.key)?.events ?? []) add(a.place, a.event, 'coser');
  if (sessions?.size) for (const { place, event, slot } of resolveSessions(sessions, allPlaces)) add(place, event, 'session', slot);
  return [...found.values()]
    .map((e) => ({ ...e, sources: SOURCE_ORDER.filter((s) => e.sources.includes(s)) }))
    .filter((e) => filter === 'all' || e.sources.includes(filter))
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin || a.key.localeCompare(b.key));
}

/** 按时间重叠分组:首尾相接(10:30 结束、10:30 开始)不算冲突;A–B、B–C 重叠则 A、B、C 同组。 */
export function agendaGroups(input: AgendaInput & { hidden?: ReadonlySet<string> }): AgendaGroup[] {
  const groups: AgendaGroup[] = [];
  let end = -1;
  for (const entry of agendaEntries(input)) {
    const last = groups[groups.length - 1];
    if (last && entry.startMin < end) {
      last.entries.push(entry);
      last.conflict = true;
      end = Math.max(end, entry.endMin);
      last.end = hhmm(end);
    } else {
      groups.push({ key: entry.key, start: entry.start, end: entry.end, conflict: false, entries: [entry], visible: [], hidden: 0 });
      end = entry.endMin;
    }
  }
  for (const g of groups) {
    g.visible = g.entries.filter((e) => !input.hidden?.has(hiddenKey(e.event.id, e.slot)));
    g.hidden = g.entries.length - g.visible.length;
  }
  return groups;
}

// —— 隐藏:只影响收藏页日程的显示;粒度是单个时段,键 = 记录 id|时段(与收藏单个场次同格式);无时段则只用记录 id。 ——

export const hiddenKey = (eventId: string, slot?: string) => (slot ? `${eventId}|${slot}` : eventId);

/** 读本机存的 JSON(字符串数组);坏数据、非字符串项丢掉。 */
export function parseHidden(text: string | null | undefined): Set<string> {
  try {
    const raw = JSON.parse(text ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && !!x) : []);
  } catch {
    return new Set();
  }
}
export const serializeHidden = (hidden: ReadonlySet<string>) => JSON.stringify([...hidden].sort());

export function hideEntry(hidden: ReadonlySet<string>, key: string): Set<string> {
  return new Set(hidden).add(key);
}

/** 小眼睛:把这个时段(组)里的演出恢复显示;只恢复这一组里的各个时段,同记录在别处的其他时段、别的演出都不动。 */
export function revealGroup(hidden: ReadonlySet<string>, group: Pick<AgendaGroup, 'entries'>): Set<string> {
  const next = new Set(hidden);
  for (const e of group.entries) next.delete(hiddenKey(e.event.id, e.slot));
  return next;
}

/** 清掉数据里已不存在的事件(键里 | 前的记录 id);取消收藏不清,重新收藏仍然隐藏;新事件不在集合里,默认显示。 */
export function pruneHidden(hidden: ReadonlySet<string>, places: readonly Place[]): Set<string> {
  const valid = new Set<string>();
  for (const p of places) for (const e of p.entries) valid.add(e.id);
  return new Set([...hidden].filter((k) => valid.has(k.split('|')[0])));
}

// —— 收藏单个场次:一条出演/活动记录里的某一个时段;键是 事件 id|时段(与日程条目 key 相同)。 ——

export const sessionKey = (eventId: string, slot: string) => `${eventId}|${slot}`;

/** 读本机存的 JSON(字符串数组);坏数据、非字符串项丢掉。 */
export const parseSessions = parseHidden;
export const serializeSessions = serializeHidden;

export function toggleSession(sessions: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(sessions);
  if (!next.delete(key)) next.add(key);
  return next;
}

export interface SavedSession {
  key: string;
  event: EventRecord;
  place: Place;
  slot: string;
}

/** 把收藏的场次键对回数据里的事件;事件已不存在、已取消或时段已改的忽略(不报错)。 */
export function resolveSessions(sessions: ReadonlySet<string>, places: readonly Place[]): SavedSession[] {
  if (!sessions.size) return [];
  const out: SavedSession[] = [];
  for (const place of places)
    for (const event of place.entries) {
      if (!isActiveState(event)) continue;
      for (const slot of new Set(event.slots)) {
        const key = sessionKey(event.id, slot);
        if (sessions.has(key) && parseSlot(slot)) out.push({ key, event, place, slot });
      }
    }
  return out;
}

/** 收藏页「收藏的场次」列表:跨日,按日期、开始时间排序。 */
export function savedSessionList(sessions: ReadonlySet<string>, places: readonly Place[]): (SavedSession & { day: string; start: string; end: string })[] {
  return resolveSessions(sessions, places)
    .map((r) => {
      const s = parseSlot(r.slot)!;
      return { ...r, day: s.day, start: hhmm(s.startHour * 60 + s.startMinute), end: hhmm(s.endHour * 60 + s.endMinute) };
    })
    .sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start) || a.key.localeCompare(b.key));
}

/** 清掉数据里已不存在的场次(事件没了或时段不在了)。只在数据已加载后调用。 */
export function pruneSessions(sessions: ReadonlySet<string>, places: readonly Place[]): Set<string> {
  const valid = new Set<string>();
  for (const p of places) for (const e of p.entries) for (const slot of e.slots) valid.add(sessionKey(e.id, slot));
  return new Set([...sessions].filter((k) => valid.has(k)));
}
