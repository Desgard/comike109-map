// 从原网页脚本移植的归并、筛选、排期规则。纯函数,tests/ 里有测试。
import { publishedOrder } from './notes';
import { site } from './site';
import type { Dataset, EventRecord, PerkKind, Place, PlaceKind } from './types';

export const DAYS = ['29', '30', '31'] as const;

export const isPin = (e: EventRecord) => e.id.startsWith('mapxy-');
export const isPerk = (e: EventRecord) => e.id.startsWith('perks-');
export const isCatalog = (e: EventRecord) => e.id.startsWith('catalog-');
/** 「官方拍摄区」「名单待公布」这类占位行,不是某个具体的 Coser。 */
export const isProgram = (e: EventRecord) =>
  isCatalog(e) || /官方拍摄区|公共拍摄区|名单待公布|姓名待公布|官方 COS 舞台|官方 COS 出演|企业参展待核实|展台物贩/.test(e.coser);
export const isActiveState = (e: EventRecord) => e.state !== 'cancelled';
/** 有 COS 看点:具体 Coser,或官方宣布会有 Coser。 */
export const isCos = (e: EventRecord) =>
  !isPin(e) && !isPerk(e) && !isCatalog(e) && (!isProgram(e) || /官方 COS|官方 Coser|名单待公布/.test(e.coser));

export function perkKind(e: EventRecord): PerkKind {
  if (e.character === '无料' || e.character === '条件无料') return 'free';
  if (e.character === '合照' || e.character === '拍立得') return 'photo';
  return 'event';
}

export const activeOn = (e: EventRecord, day: string) => !day || !e.dates.length || e.dates.includes(day);

export const chineseRole = (e: EventRecord) => site.localizedRoles[e.booth]?.[e.character] ?? '';
export const roleLabel = (e: EventRecord) => (chineseRole(e) ? `${chineseRole(e)} / ${e.character}` : e.character);

export interface QuickCard {
  key: string;
  event: EventRecord;
  /** 只知道会有 Coser,名单未公布 */
  notice: boolean;
  slots: string[];
}
export interface QuickGroup {
  day: string;
  cards: QuickCard[];
}

/** 网页点地图摊位后的「COS 快览」:只列已确认的出演,按天分组,同人同角色去重。 */
export function quickGroups(p: Place, day: string): QuickGroup[] {
  const rows = p.entries.filter((e) => e.state === 'confirmed' && !isPin(e) && !isPerk(e) && !isCatalog(e));
  if (!rows.length) return [];
  const cards = (list: EventRecord[], d: string) => {
    const seen = new Map<string, QuickCard>();
    for (const e of list) {
      const key = `${e.coser}|${e.character}`;
      const slots = e.slots.filter((s) => !d || s.startsWith(d + ' '));
      const card = seen.get(key);
      if (card) card.slots = [...new Set([...card.slots, ...slots])].sort();
      else seen.set(key, { key, event: e, notice: isProgram(e), slots });
    }
    return [...seen.values()];
  };
  const groups: QuickGroup[] = [];
  for (const d of day ? [day] : DAYS) {
    const list = rows.filter((e) => e.dates.includes(d));
    // 单日视图即使没人也要给出「暂无」
    if (list.length || day) groups.push({ day: d, cards: cards(list, d) });
  }
  const unknown = rows.filter((e) => !e.dates.length);
  if (unknown.length) groups.push({ day: '', cards: cards(unknown, '') });
  return groups;
}

/** 某个摄影区里已公开出场的 Coser(含已取消的,方便知道不用去了) */
export const areaCast = (events: EventRecord[], hall: string) =>
  events.filter((e) => e.hall === hall && !e.id.endsWith('-area') && !isPerk(e) && !isPin(e) && !isProgram(e) && (e.state === 'confirmed' || e.state === 'cancelled'));

const TIMING_ZH = { sep: '、', timeTba: '时段待公布', dateTimeTba: '日期／时段待公布', orderTimeTba: '时间待公布', orderAt: (group: string, rank: number) => `${group} · 第 ${rank} 位` };

/** 出演时间文字:有具体时段写时段;已公布出场顺序的补上「第 n 位」 */
export function timing(e: EventRecord, day: string, words = TIMING_ZH): string {
  const slots = e.slots.filter((s) => !day || s.startsWith(day + ' '));
  const order = publishedOrder(e, day).map((o) => (day ? '' : `12/${o.day} · `) + words.orderAt(o.group, o.rank));
  if (slots.length) return [slots.map((s) => '12/' + s).join(' · '), ...(order.length ? [order.join('；')] : [])].join(' · ');
  if (order.length) return `${order.join('；')} · ${words.orderTimeTba}`;
  if (e.dates.length) return e.dates.map((d) => '12/' + d).join(words.sep) + ' · ' + words.timeTba;
  return words.dateTimeTba;
}

export const normalizeName = (s: string) => (s ?? '').normalize('NFKC').replace(/[\s・]/g, '').toLowerCase();

export function kindOf(hall: string): PlaceKind {
  if (hall === 'circle') return 'circle';
  if (hall.startsWith('west') || hall.startsWith('south')) return 'corp';
  if (hall === 'pending') return 'pending';
  return 'area';
}

export function placeKeyOf(e: EventRecord): string {
  if (e.hall === 'pending' || e.hall === 'circle') return e.id;
  if (!e.booth) return e.hall;
  const key = `${e.hall}-${e.booth}`;
  const merged = site.declared[key] || key;
  return site.aliases[merged] ?? merged;
}

export const zoneName = (hall: string) => site.zones[hall] ?? hall;
const hallOrder = Object.keys(site.zones);
const orderOf = (hall: string) => {
  const i = hallOrder.indexOf(hall);
  return i < 0 ? hallOrder.length : i;
};

export function buildPlaces(events: EventRecord[]): Place[] {
  const map = new Map<string, Place>();
  for (const e of events) {
    const id = placeKeyOf(e);
    let place = map.get(id);
    if (!place) {
      place = { id, hall: e.hall, booth: e.booth, name: e.brand, original: '', kind: kindOf(e.hall), entries: [] };
      map.set(id, place);
    }
    place.entries.push(e);
  }
  for (const p of map.values()) {
    const catalog = p.entries.find(isCatalog)?.brand;
    if (p.kind === 'corp') p.name = site.cnNames[p.booth] ?? p.name;
    const original = (p.kind === 'corp' ? site.jpNames[p.booth] : '') || catalog || p.entries[0]?.brand || '';
    p.original = original === p.name ? '' : original;
  }
  return [...map.values()].sort(
    (a, b) =>
      orderOf(a.hall) - orderOf(b.hall) ||
      (parseInt(a.booth, 10) || 0) - (parseInt(b.booth, 10) || 0) ||
      a.name.localeCompare(b.name),
  );
}

export type Region = '' | 'west' | 'south' | 'other';
export type Content = '' | 'cos' | 'free' | 'photo' | 'instant' | 'event' | 'purchase';

export interface Filters {
  day: string;
  region: Region;
  content: Content;
  query: string;
}

export function inRegion(p: Place, region: Region): boolean {
  if (!region) return true;
  if (region === 'other') return p.kind !== 'corp';
  return p.hall.startsWith(region);
}

export function hasContent(e: EventRecord, p: Place, content: Content): boolean {
  if (!content) return true;
  if (!isActiveState(e)) return false;
  if (content === 'cos') return p.kind === 'corp' && isCos(e);
  if (!isPerk(e)) return false;
  if (content === 'instant') return e.character === '拍立得';
  if (content === 'purchase') return e.character === '购买特典';
  if (content === 'event') return e.character === '活动';
  return perkKind(e) === content;
}

export interface PlaceSummary {
  /** 当天列出的具体 Coser 人数 */
  cosers: number;
  /** 官方宣布有 COS */
  cos: boolean;
  free: boolean;
  photo: boolean;
  event: boolean;
}

export function summarize(p: Place, day: string): PlaceSummary {
  const live = p.entries.filter((e) => !isPin(e) && isActiveState(e) && activeOn(e, day));
  const people = live.filter((e) => !isPerk(e) && !isProgram(e));
  const perks = new Set(live.filter(isPerk).map(perkKind));
  return {
    cosers: new Set(people.map((e) => normalizeName(e.coser))).size,
    cos: p.kind === 'corp' && live.some(isCos),
    free: perks.has('free'),
    photo: perks.has('photo'),
    event: perks.has('event'),
  };
}

export interface CoserRow {
  key: string;
  name: string;
  characters: string[];
  /** 角色原名;characters 优先用中文名 */
  originals: string[];
  place: Place;
  dates: string[];
  slots: string[];
  photo: string;
}

/** 按「人 + 展台」归并出演记录(同一人分日会有多条)。 */
export function coserRows(places: Place[], day: string): CoserRow[] {
  const rows = new Map<string, CoserRow>();
  for (const place of places) {
    for (const e of place.entries) {
      if (isPin(e) || isPerk(e) || isProgram(e) || !isActiveState(e) || !activeOn(e, day)) continue;
      const key = `${place.id}|${normalizeName(e.coser)}`;
      let row = rows.get(key);
      if (!row) {
        row = { key, name: e.coser, characters: [], originals: [], place, dates: [], slots: [], photo: '' };
        rows.set(key, row);
      }
      const role = chineseRole(e) || e.character;
      if (role && !row.characters.includes(role)) row.characters.push(role);
      if (e.character && !row.originals.includes(e.character)) row.originals.push(e.character);
      for (const d of e.dates) if (!row.dates.includes(d)) row.dates.push(d);
      for (const s of e.slots) if ((!day || s.startsWith(day + ' ')) && !row.slots.includes(s)) row.slots.push(s);
      row.photo ||= e.photo;
    }
  }
  for (const r of rows.values()) {
    r.dates.sort();
    r.slots.sort();
  }
  return [...rows.values()];
}

export interface AgendaItem {
  key: string;
  start: string;
  end: string;
  title: string;
  place: Place;
}

/** 收藏展台在某一天已公布的时段,按开始时间排序。 */
export function agenda(places: Place[], day: string): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const place of places) {
    for (const e of place.entries) {
      if (!isActiveState(e)) continue;
      for (const slot of e.slots) {
        const m = /^(\d+) (\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(slot);
        if (m && m[1] === day) items.push({ key: `${e.id}-${slot}`, start: m[2], end: m[3], title: e.coser, place });
      }
    }
  }
  return items.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export const safeUrl = (url: string) => (/^https:\/\//i.test(url) ? url : '');

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** 校验并清洗接口返回值;结构不对就抛错,保留旧数据。 */
export function parseDataset(input: unknown): Dataset {
  const d = input as { updated?: unknown; mapUrl?: unknown; events?: unknown } | null;
  if (!d || !Array.isArray(d.events) || !d.events.length || Number.isNaN(Date.parse(str(d.updated)))) {
    throw new Error('数据格式不对');
  }
  const events: EventRecord[] = [];
  for (const r of d.events as Record<string, unknown>[]) {
    if (!r || typeof r.id !== 'string' || typeof r.hall !== 'string') continue;
    events.push({
      id: r.id,
      hall: r.hall,
      booth: str(r.booth),
      brand: str(r.brand),
      coser: str(r.coser),
      character: str(r.character),
      state: str(r.state),
      notes: str(r.notes),
      source: safeUrl(str(r.source)),
      profile: safeUrl(str(r.profile)),
      reference: safeUrl(str(r.reference)),
      photo: safeUrl(str(r.photo)),
      characterImage: safeUrl(str(r.characterImage)),
      photoLabel: str(r.photoLabel),
      characterImageLabel: str(r.characterImageLabel),
      dates: strs(r.dates),
      slots: strs(r.slots),
      updatedAt: str(r.updatedAt),
    });
  }
  if (!events.length) throw new Error('数据为空');
  return { updated: str(d.updated), mapUrl: safeUrl(str(d.mapUrl)), events };
}

export const isNewer = (next: Dataset, current: Dataset) => Date.parse(next.updated) > Date.parse(current.updated);

// ---- 地图展位的类型标记 ----

export type BoothFeature = 'plain' | 'cos' | 'event' | 'both';
export interface BoothFlags {
  feature: BoothFeature;
  /** 有无料(部分需完成条件) */
  gift: boolean;
}

const isCoserRow = (e: EventRecord) => e.state === 'confirmed' && !isPin(e) && !isPerk(e) && !isProgram(e);
const isCoserNotice = (e: EventRecord) => e.state === 'confirmed' && !isPin(e) && !isPerk(e) && !isCatalog(e) && isProgram(e);
const INTERACTIVE = /摄影会|撮影会|拍照|试玩|体验|游戏|挑战|投票|舞台|签名|抽奖|谈话|登场|演出|广播|互动|变装|特典会|自由参加|到场派/;
const RETAIL = /^(?:会场原创周边销售|「胜利福袋」主题周边物贩|周边销售|本届新绘周边及展台活动)$/;

/** 展位在地图上的标记:有 Coser / 有活动 / 两者 / 一般,另有无料角标。day 非空时只算当天已确认的。 */
export function boothFlags(p: Place, day: string): BoothFlags {
  const rows = p.entries.filter((e) => e.state === 'confirmed' && (!day || e.dates.includes(day)));
  const cos = rows.some(
    (e) =>
      isCoserRow(e) ||
      (isCoserNotice(e) && /coser|官方\s*cos|cosplay|コスプレ/i.test(`${e.coser} ${e.notes}`)) ||
      (isPerk(e) && /coser(?:\s*摄影会|\s*撮影会|\s*登台)|有\s*coser/i.test(e.coser)),
  );
  const event = rows.some(
    (e) =>
      isPerk(e) &&
      (perkKind(e) === 'photo' ||
        (perkKind(e) === 'free' && /拼图|投票|挑战|试玩|体验|互动|集章/.test(e.coser)) ||
        (perkKind(e) === 'event' && e.character === '活动' && INTERACTIVE.test(e.coser) && !RETAIL.test(e.coser))),
  );
  return { feature: cos ? (event ? 'both' : 'cos') : event ? 'event' : 'plain', gift: rows.some((e) => isPerk(e) && perkKind(e) === 'free') };
}
