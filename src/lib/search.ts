// 多语言搜索、联想和名录排序。移植自原网页。纯函数。
import { activeOn, chineseRole, type Filters, hasContent, inRegion, isPerk, isPin, isProgram, roleLabel, summarize, zoneName } from './model';
import { fixedLabel } from './i18n';
import { handleName, personMeta, type Profile } from './profiles';
import { site } from './site';
import { fold, kana, rankSearch, romanize, searchTerms, splitAliases } from './text';
import type { EventRecord, Place } from './types';

export type SuggestionKind = 'booth' | 'area' | 'coser' | 'role';
export interface Suggestion {
  key: string;
  kind: SuggestionKind;
  /** 中文界面的显示名,也用于排序;地点说明由界面按语言拼 */
  label: string;
  terms: string[];
  /** 只在来源页名单上、没有出演记录的人为空 */
  place?: Place;
  event?: EventRecord;
}

const placeCache = new WeakMap<Place, Suggestion[]>();

function placeSuggestions(p: Place): Suggestion[] {
  let rows = placeCache.get(p);
  if (rows) return rows;
  rows = [];
  const seen = new Set<string>();
  const add = (kind: SuggestionKind, label: string, terms: (string | undefined | string[])[], event?: EventRecord) => {
    const key = `${kind}|${p.id}|${fold(label)}|${kind === 'role' ? fold(event!.coser) : ''}`;
    if (!label || seen.has(key)) return;
    seen.add(key);
    rows!.push({ key, kind, label, terms: searchTerms(label, ...terms), place: p, event });
  };
  const halls = [zoneName(p.hall), fixedLabel('en', zoneName(p.hall)), fixedLabel('ja', zoneName(p.hall))];
  const [reading, aliases] = site.boothSearch[p.booth] ?? [];
  if (p.kind === 'corp' || p.kind === 'area') {
    const brands = [...new Set(p.entries.map((e) => e.brand))];
    add(p.kind === 'corp' ? 'booth' : 'area', p.name, [p.booth, p.id, p.original, halls, reading, splitAliases(aliases), brands]);
  }
  for (const e of p.entries) {
    if (isPin(e) || isPerk(e) || isProgram(e) || e.id === 'park-area' || /待公布|待核实/.test(e.coser)) continue;
    const [jp, other] = personMeta(e.coser);
    add('coser', e.coser, [jp, splitAliases(other), handleName(e.profile)], e);
    if (e.character && !/待公布|未公布|未确认/.test(e.character)) {
      const labels = [e.character, chineseRole(e), ...e.character.split(/\s*[/／]\s*/)].filter(Boolean);
      const translated = Object.entries(site.roleSearch)
        .filter(([name]) => (name.length <= 3 ? labels.some((x) => fold(x) === fold(name)) : labels.some((x) => x.includes(name))))
        .flatMap(([, value]) => splitAliases(value));
      add('role', roleLabel(e), [labels, translated], e);
    }
  }
  placeCache.set(p, rows);
  return rows;
}

export function suggest(places: Place[], query: string, limit = 10): Suggestion[] {
  const q = fold(query);
  if (!q) return [];
  const all = places.flatMap(placeSuggestions);
  for (const [name, url] of site.watch) {
    if (all.some((x) => x.kind === 'coser' && fold(x.label) === fold(name))) continue;
    const [jp, other] = personMeta(name);
    all.push({ key: `watch|${name}`, kind: 'coser', label: name, terms: searchTerms(name, jp, splitAliases(other), handleName(url)) });
  }
  return all
    .map((x) => ({ x, n: rankSearch(q, x.terms) }))
    .filter((g) => g.n)
    .sort((a, b) => b.n - a.n || azOrder.compare(a.x.label, b.x.label))
    .slice(0, limit)
    .map((g) => g.x);
}

/** 展台是否匹配搜索词(q 已 fold) */
function placeMatches(p: Place, q: string) {
  return (
    placeSuggestions(p).some((x) => rankSearch(q, x.terms)) ||
    [p.name, p.original, p.booth, p.hall, zoneName(p.hall), ...p.entries.flatMap((e) => [e.brand, e.coser, e.character, chineseRole(e), e.notes])].some((s) => fold(s).includes(q))
  );
}

export function filterPlaces(places: Place[], f: Filters): Place[] {
  const q = fold(f.query);
  return places.filter(
    (p) =>
      inRegion(p, f.region) &&
      p.entries.some((e) => !isPin(e) && activeOn(e, f.day) && hasContent(e, p, f.content)) &&
      (!q || placeMatches(p, q)),
  );
}

export type BoothSort = 'default' | 'az' | 'kana';
export type CosSort = 'az' | 'kana' | 'followers';

const azOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const jaOrder = new Intl.Collator('ja', { sensitivity: 'base', numeric: true });
const zhOrder = new Intl.Collator('zh-u-co-pinyin', { sensitivity: 'base', numeric: true });

/** [拉丁排序键, 假名读音, 原名] */
export type SortKeys = [string, string, string];

const kanaRead = (s: string) => (/^[\p{P}\p{S}\d ]*[ぁ-ゖ]/u.test(kana(s)) ? kana(s).split(/\p{Script=Han}/u)[0] : '');
const latinKey = (...values: string[]) => values.map(fold).find((v) => /^[a-z]/.test(v)) || '';

export function personKeys(name: string, profile = ''): SortKeys {
  const [reading, aliases] = personMeta(name);
  const jp = reading || kanaRead(name);
  return [latinKey(...splitAliases(aliases), name, romanize(jp), handleName(profile)), jp, name];
}

export function placeKeys(p: Place): SortKeys {
  const [reading, aliases] = site.boothSearch[p.booth] ?? [];
  const original = p.original || p.name;
  const jp = reading || kanaRead(original);
  return [latinKey(...splitAliases(aliases), p.name, original, romanize(jp)), jp, p.name];
}

export function compareKeys(a: SortKeys, b: SortKeys, mode: CosSort): number {
  const i = mode === 'kana' ? 1 : 0;
  if (a[i] && b[i]) {
    const c = (i ? jaOrder : azOrder).compare(a[i], b[i]);
    if (c) return c;
  } else if (a[i] !== b[i]) return a[i] ? -1 : 1;
  return (i ? jaOrder : zhOrder).compare(a[2], b[2]);
}

export function sortBy<T>(list: T[], keys: (item: T) => SortKeys, mode: CosSort): T[] {
  return list
    .map((item) => [item, keys(item)] as const)
    .sort((a, b) => compareKeys(a[1], b[1], mode))
    .map(([item]) => item);
}

export const sortPeople = <T extends { coser: string; profile: string }>(list: T[], mode: CosSort) =>
  sortBy(list, (e) => personKeys(e.coser, e.profile), mode);

export const sortProfiles = (list: Profile[], mode: CosSort) =>
  sortBy(list, (p) => personKeys(p.name, p.homepage || p.events[0]?.event.profile), mode);

/**
 * 展台默认排序(热门):当天 Coser 人数多的在前(口径同展台卡片的「COS N 人」,即 summarize().cosers,
 * 随日期筛选);同数按展台号自然升序(1161 在 2621 前),没有展台号的排同数组最后;其余保持传入顺序。
 */
export function sortBoothsByCosers(list: Place[], day: string): Place[] {
  const booth = new Intl.Collator('ja', { sensitivity: 'base', numeric: true });
  return list
    .map((p, i) => ({ p, i, n: summarize(p, day).cosers }))
    .sort((a, b) => b.n - a.n || (a.p.booth ? 0 : 1) - (b.p.booth ? 0 : 1) || booth.compare(a.p.booth, b.p.booth) || a.i - b.i)
    .map((x) => x.p);
}
