// 收藏页「日程」的聚合:收藏的展台 + 收藏的 Coser → 当天已公布的具体时段,
// 重叠的演出合并成冲突组,每条标明因为关注了展台还是 Coser。纯函数,tests/agenda.test.ts 覆盖。
import { parseSlot } from './calendar';
import { isActiveState } from './model';
import type { Appearance } from './profiles';
import type { EventRecord, Place } from './types';

export type AgendaSource = 'place' | 'coser';
export type AgendaFilter = 'all' | 'place' | 'coser';
export const AGENDA_FILTERS: AgendaFilter[] = ['all', 'place', 'coser'];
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
  /** 因为关注了展台 / Coser 而出现;两者都关注则都有 */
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
}

/** 当天有具体起止时段、没取消的条目(按事件+时段去重),带关注来源,按开始时间排序。 */
export function agendaEntries({ places, cosers, profiles, day, filter = DEFAULT_AGENDA_FILTER }: AgendaInput): AgendaEntry[] {
  if (!day) return [];
  const found = new Map<string, AgendaEntry>();
  const add = (place: Place, event: EventRecord, source: AgendaSource) => {
    if (!isActiveState(event)) return;
    for (const slot of new Set(event.slots)) {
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
  return [...found.values()]
    .map((e) => ({ ...e, sources: (['place', 'coser'] as const).filter((s) => e.sources.includes(s)) }))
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
    g.visible = g.entries.filter((e) => !input.hidden?.has(e.event.id));
    g.hidden = g.entries.length - g.visible.length;
  }
  return groups;
}

// —— 隐藏:只影响收藏页日程的显示;粒度是整条出演记录(事件 id),它在当天所有时段都折叠。 ——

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

/** 小眼睛:把这个时段(组)里的演出恢复显示;恢复的是整条出演记录,同一记录的其他时段也会一并显示,别的记录不动。 */
export function revealGroup(hidden: ReadonlySet<string>, group: Pick<AgendaGroup, 'entries'>): Set<string> {
  const next = new Set(hidden);
  for (const e of group.entries) next.delete(e.event.id);
  return next;
}

/** 清掉数据里已不存在的事件 id;取消收藏不清,重新收藏仍然隐藏;新事件不在集合里,默认显示。 */
export function pruneHidden(hidden: ReadonlySet<string>, places: readonly Place[]): Set<string> {
  const valid = new Set<string>();
  for (const p of places) for (const e of p.entries) valid.add(e.id);
  return new Set([...hidden].filter((k) => valid.has(k)));
}
