// Coser 名单的筛选与排序:类型(企业/同人)、出展日期、同人摊位、国籍、X 粉丝数。移植自原网页,纯函数。
import { isCatalog, isPerk, isPin } from './model';
import { type Appearance, isNamedPerson, nationalityOf, type Profile, profileMatches, topFollowers } from './profiles';
import { compareKeys, personKeys, type SortKeys } from './search';
import type { EventRecord, Place } from './types';

export type RosterKind = '' | 'corporate' | 'circle';
export type RosterSort = 'az' | 'kana' | 'popularity';
export const UNKNOWN_COUNTRY = 'unknown';

export interface RosterFilter {
  kind: RosterKind;
  day: string;
  /** 同人摊位(place id) */
  booth: string;
  /** 国籍中文名,或 UNKNOWN_COUNTRY;空为不限 */
  country: string;
  query: string;
  /** 出场时段的整点小时('10'–'17');空为不限 */
  hour: string;
}

export const emptyRoster: RosterFilter = { kind: '', day: '', booth: '', country: '', query: '', hour: '' };

/** 可选的整点时段 */
export const HOURS = ['10', '11', '12', '13', '14', '15', '16', '17'] as const;

export interface HourSlot {
  day: string;
  start: number;
  slot: string;
  /** 12/30 10:30–11:00 */
  label: string;
}

/** 这条记录在某个整点小时内有出场的时段(只认公布了起止时间的记录,不把开馆时间当出演时间) */
export function hourSlots(e: EventRecord, day: string, hour: string): HourSlot[] {
  if (e.state !== 'confirmed' || hour === '') return [];
  const lo = Number(hour) * 60;
  const hi = lo + 60;
  const items = new Map<string, HourSlot>();
  for (const slot of e.slots ?? []) {
    const m = /^(29|30|31) ([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(slot);
    if (!m || (day && m[1] !== day)) continue;
    const start = Number(m[2]) * 60 + Number(m[3]);
    const end = Number(m[4]) * 60 + Number(m[5]);
    if (end > start && start < hi && end > lo) items.set(slot, { day: m[1], start, slot, label: `12/${m[1]} ${slot.slice(3).replace('-', '–')}` });
  }
  return [...items.values()].sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
}

/** 企业展台、同人摊位;摄影区、待核实没有摊位号的不算 */
export const boothClass = (p: Place): RosterKind => (p.kind === 'corp' && p.booth ? 'corporate' : p.kind === 'circle' && p.booth ? 'circle' : '');

const appearanceMatches = ({ place, event }: Appearance, f: RosterFilter, kind = f.kind, booth = f.booth) =>
  f.hour !== ''
    ? event.character !== '作品寄售' &&
      (!kind || boothClass(place) === kind) &&
      (!booth || (!!boothClass(place) && place.id === booth)) &&
      hourSlots(event, f.day, f.hour).length > 0
    : event.state === 'confirmed' &&
  (!f.day || event.dates.includes(f.day)) &&
  (!kind || boothClass(place) === kind) &&
  (!booth || (!!boothClass(place) && place.id === booth));

const countryOf = (p: Profile) => nationalityOf(p)?.name ?? UNKNOWN_COUNTRY;

export function filterRoster(list: Profile[], f: RosterFilter): Profile[] {
  const byEvent = !!(f.day || f.booth || f.kind || f.hour);
  return list.filter(
    (p) =>
      (!byEvent || p.events.some((a) => appearanceMatches(a, f))) &&
      (!f.country || countryOf(p) === f.country) &&
      profileMatches(p, f.query),
  );
}

/** 筛选条里的国籍选项:出现过的已核实国籍(按中文排序)。「未核实」由界面固定追加。 */
export const countryOptions = (list: Profile[]) =>
  [...new Set(list.map((p) => nationalityOf(p)?.name).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'zh'));

export interface BoothOption {
  id: string;
  place: Place;
  /** 在这个摊位出摊的人(主名字) */
  people: string[];
}

/** 同人摊位选项:按所选日期,只列有已核实记录的摊位 */
export function circleBoothOptions(list: Profile[], day: string): BoothOption[] {
  const found = new Map<string, BoothOption>();
  for (const p of list) {
    for (const a of p.events) {
      if (!appearanceMatches(a, { ...emptyRoster, day }, 'circle', '')) continue;
      const item = found.get(a.place.id) ?? { id: a.place.id, place: a.place, people: [] };
      if (!item.people.includes(p.name)) item.people.push(p.name);
      found.set(a.place.id, item);
    }
  }
  return [...found.values()].sort((a, b) => a.place.booth.localeCompare(b.place.booth, 'ja', { numeric: true }));
}

export interface RosterRow {
  profile: Profile;
  /** 热度排名(并列同名次);只在按粉丝数排序且有记录时有值 */
  rank?: number;
}

/** 排序;按粉丝数时最多的在前,没有记录的排末尾,同数按 A–Z */
export function sortRoster(list: Profile[], mode: RosterSort): RosterRow[] {
  const keys = (p: Profile): SortKeys => personKeys(p.name, p.homepage || p.events[0]?.event.profile);
  if (mode !== 'popularity') {
    return list
      .map((p) => [p, keys(p)] as const)
      .sort((a, b) => compareKeys(a[1], b[1], mode))
      .map(([profile]) => ({ profile }));
  }
  const counts = new Map(list.map((p) => [p, topFollowers(p)]));
  const sorted = [...list]
    .map((p) => [p, keys(p)] as const)
    .sort((a, b) => counts.get(b[0])! - counts.get(a[0])! || compareKeys(a[1], b[1], 'az'))
    .map(([p]) => p);
  const known = sorted.filter((p) => counts.get(p)! >= 0).map((p) => counts.get(p)!);
  return sorted.map((profile) => {
    const n = counts.get(profile)!;
    return n < 0 ? { profile } : { profile, rank: known.indexOf(n) + 1 };
  });
}

/** 筛选到的人在所选时段的出场行:12/30 10:30–11:00 · 摊位 */
export function hourLines(p: Profile, f: RosterFilter): { label: string; place: Place }[] {
  if (f.hour === '') return [];
  const seen = new Set<string>();
  const out: { label: string; place: Place }[] = [];
  for (const a of p.events) {
    if (!appearanceMatches(a, f)) continue;
    for (const t of hourSlots(a.event, f.day, f.hour)) {
      const key = `${t.label}|${a.place.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ label: t.label, place: a.place });
      }
    }
  }
  return out;
}

export interface HourBooth {
  place: Place;
  rows: { label: string; coser: string; named: boolean }[];
}

/**
 * 该整点时段有出场安排的企业摊位。只在有搜索/国籍/摊位筛选时(narrow)才限定为所选人员的记录;
 * 同一时段的赠品/活动行如果已有具名 Coser 出演就不重复列出。
 */
export function hourBooths(places: Place[], people: Profile[], f: RosterFilter, narrow: boolean): HourBooth[] {
  if (f.hour === '' || f.kind === 'circle') return [];
  const matches = new Set(people.flatMap((x) => x.events.filter((r) => hourSlots(r.event, f.day, f.hour).length).map((r) => r.event.id)));
  const out: HourBooth[] = [];
  for (const place of places) {
    if (place.kind !== 'corp' || !place.booth) continue;
    const rows = place.entries
      .filter((e) => !isPin(e) && !isCatalog(e) && (!narrow || matches.has(e.id)))
      .flatMap((e) => hourSlots(e, f.day, f.hour).map((t) => ({ ...t, e })));
    if (!rows.length) continue;
    const seen = new Set<string>();
    const unique = rows
      .filter((r) => {
        if (isPerk(r.e) && rows.some((t) => !isPerk(t.e) && isNamedPerson(t.e) && r.slot === t.slot && r.e.coser.includes(t.e.coser))) return false;
        const key = `${r.e.coser}|${r.slot}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start || a.e.coser.localeCompare(b.e.coser, 'en'));
    if (unique.length) out.push({ place, rows: unique.map((r) => ({ label: r.label, coser: r.e.coser, named: isNamedPerson(r.e) })) });
  }
  return out;
}
