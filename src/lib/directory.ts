// Coser 名单的筛选与排序:类型(企业/同人)、出展日期、同人摊位、国籍、X 粉丝数。移植自原网页,纯函数。
import { type Appearance, nationalityOf, type Profile, profileMatches, topFollowers } from './profiles';
import { compareKeys, personKeys, type SortKeys } from './search';
import type { Place } from './types';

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
}

export const emptyRoster: RosterFilter = { kind: '', day: '', booth: '', country: '', query: '' };

/** 企业展台、同人摊位;摄影区、待核实没有摊位号的不算 */
export const boothClass = (p: Place): RosterKind => (p.kind === 'corp' && p.booth ? 'corporate' : p.kind === 'circle' && p.booth ? 'circle' : '');

const appearanceMatches = ({ place, event }: Appearance, f: RosterFilter, kind = f.kind, booth = f.booth) =>
  event.state === 'confirmed' &&
  (!f.day || event.dates.includes(f.day)) &&
  (!kind || boothClass(place) === kind) &&
  (!booth || (!!boothClass(place) && place.id === booth));

const countryOf = (p: Profile) => nationalityOf(p)?.name ?? UNKNOWN_COUNTRY;

export function filterRoster(list: Profile[], f: RosterFilter): Profile[] {
  const byEvent = !!(f.day || f.booth || f.kind);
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
