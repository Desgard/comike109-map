// Coser 资料:按人归并出演、整理公开账号。移植自原网页。纯函数。
import type { CoserDirectory, PersonBooth } from './cosers';
import { isPerk, isPin, isProgram, normalizeName } from './model';
import { site } from './site';
import { fold, rankSearch, searchTerms, splitAliases } from './text';
import type { EventRecord, Place } from './types';

export interface Appearance {
  place: Place;
  event: EventRecord;
}
export interface Profile {
  key: string;
  name: string;
  events: Appearance[];
  /** 来源页名单里登记的个人主页;没有为空 */
  homepage: string;
  /** 名录里这个人已核实的本人单人照(HTTPS);按绑定的人取,不按同名取 */
  photo?: string;
  photoLabel?: string;
  photoSource?: string;
  /** 按 X 账号关联到的同人摊位,按日期、桌号排序;不表示本人到场 */
  booths?: PersonBooth[];
  /** 名录给的粉丝数(粉丝最多的账号;负数是约数)。优先于随包的 site.xFollowers */
  followersX?: number;
  /** 名录里只有一个 X 账号的人,粉丝数可以落到具体账号上:handle(小写) -> 粉丝数 */
  xCounts?: Record<string, number>;
}
export interface Account {
  url: string;
  label: string;
  /** 核实来源页 */
  source: string;
}

export const isNamedPerson = (e: EventRecord) =>
  !isPin(e) && !isPerk(e) && !isProgram(e) && !/^(官方|独立主办)|名单待|姓名待|不明|参展待核实/.test(e.coser || '');

const canonicalPerson = (s: string) => (Object.hasOwn(site.personAliases, s) ? site.personAliases[s] : s);
const keyForPerson = (s: string) => String(canonicalPerson(s) || '').normalize('NFKC').toLowerCase().replace(/[\s·・_]/g, '');

export function platformFor(raw: string): string {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    const h = u.hostname.replace(/^www\./, '');
    const p = u.pathname;
    if (['x.com', 'twitter.com'].includes(h) && /^\/[a-zA-Z0-9_]{1,30}\/?$/.test(p) && !['/home', '/intent', '/i', '/search'].includes(p.replace(/\/$/, ''))) return 'X';
    if (h === 'instagram.com' && /^\/[a-zA-Z0-9_.]+\/?$/.test(p)) return 'Instagram';
    if (h === 'space.bilibili.com' && /^\/\d+\/?$/.test(p)) return 'B站';
    if (h === 'xiaohongshu.com' && /^\/user\/profile\/[a-f0-9]+\/?$/i.test(p)) return '小红书';
    if ((h === 'douyin.com' && p.startsWith('/user/')) || h === 'v.douyin.com') return '抖音';
    if (h === 'tiktok.com' && p.startsWith('/@')) return 'TikTok';
    if (h === 'youtube.com' && /^\/(?:@|channel\/|c\/)/.test(p)) return 'YouTube';
    if (h === 'weibo.com' || h === 'm.weibo.cn') return '微博';
  } catch {}
  return '';
}

function cleanProfileURL(raw: string) {
  const platform = platformFor(raw);
  if (!platform) return '';
  const u = new URL(raw);
  const host = platform === 'X' ? 'x.com' : u.host;
  return `https://${host}${u.pathname}`.replace(/\/$/, '');
}

export function handleName(link: string): string {
  try {
    const u = new URL(link);
    if (!['x.com', 'twitter.com', 'www.x.com', 'www.instagram.com', 'instagram.com'].includes(u.hostname)) return '';
    const v = u.pathname.split('/')[1];
    return v && !['i', 'p', 'intent', 'reel'].includes(v) ? v : '';
  } catch {
    return '';
  }
}

/** 韩国 Coser 的公开韩文艺名行:[韩文, 拉丁名, 中文名, 主页] */
export const koreanName = (name: string): string[] | null => (Object.hasOwn(site.koreanPublicNames, name) ? site.koreanPublicNames[name] : null);

/** 名单和卡片上的显示名:韩国 Coser 写成「韩文 · 拉丁名 · 中文名」,其余原样 */
export const displayPerson = (name: string) => {
  const row = koreanName(name);
  return row ? row.slice(0, 3).filter(Boolean).join(' · ') : name;
};

/** [假名读音, 别名(| 分隔)];韩文艺名、拉丁名、中文名一并算作别名,搜得到也排得进 A–Z */
export const personMeta = (name: string): string[] => {
  const current = Object.entries(site.peopleSearch).find(([k]) => fold(k) === fold(name))?.[1] ?? [];
  const row = koreanName(name);
  return row ? [current[0] ?? '', [row[1], row[0], row[2], current[1], name].filter(Boolean).join('|')] : current;
};

const platformOrder = ['X', 'Instagram', '小红书', 'B站', '抖音', 'TikTok', 'YouTube', '微博'];

export function accountsFor(p: Profile): Account[] {
  const links: [string, string][] = [
    ...(Object.hasOwn(site.checkedSocials, p.name) ? site.checkedSocials[p.name] : []),
    ...(Object.hasOwn(site.crossPlatformAccounts, p.name) ? site.crossPlatformAccounts[p.name] : []),
    ...p.events.map(({ event: e }): [string, string] => [e.profile, e.source]).filter(([url]) => platformFor(url)),
    ...(p.homepage ? [[p.homepage, ''] as [string, string]] : []),
  ];
  const found = new Map<string, Account>();
  for (const [raw, source] of links) {
    const url = cleanProfileURL(raw);
    if (!url || found.has(url.toLowerCase())) continue;
    found.set(url.toLowerCase(), { url, label: platformFor(url), source });
  }
  return [...found.values()].sort((a, b) => platformOrder.indexOf(a.label) - platformOrder.indexOf(b.label));
}

export const accountHandle = (a: Account) =>
  ['X', 'Instagram', 'TikTok'].includes(a.label) ? `@${a.url.split('/').at(-1)!.replace(/^@/, '')}` : '';

/** 能当本人照片用的图:合图、海报、参考图都不算 */
export const portraitOf = (p: Profile) =>
  p.events.map((a) => a.event).find((e) => e.photo && e.photoLabel && !/合图|阵容图|海报|群像|参考图|非 Coser|不是 Coser/.test(e.photoLabel));

export interface PublicPortrait {
  url: string;
  label: string;
  /** 出处页 */
  credit: string;
}

/** 没有出演照片时的回退头像:已核实的跨平台本人照,其次是 X 公开头像 */
export function fallbackPortrait(p: Profile): PublicPortrait | undefined {
  const accounts = accountsFor(p).filter((a) => a.label === 'X');
  for (const a of accounts) {
    const key = handleName(a.url).toLowerCase();
    if (Object.hasOwn(site.crossPlatformPortraits, key)) {
      const row = site.crossPlatformPortraits[key];
      return { url: row[0], label: `${displayPerson(p.name)} · ${row[1]}`, credit: row[2] };
    }
  }
  for (const a of accounts) {
    const key = handleName(a.url).toLowerCase();
    if (Object.hasOwn(site.recentPublicAvatars, key)) return { url: site.recentPublicAvatars[key][0], label: `${displayPerson(p.name)} · X`, credit: site.recentPublicAvatars[key][1] };
  }
  return undefined;
}

/** 头像候选,按优先级:名录里人物自己的 photo,其次出演记录里的本人照,最后公开头像回退;去重。没有可信图就是空数组 */
export function portraitsFor(p: Profile): { url: string; label: string }[] {
  const out: { url: string; label: string }[] = [];
  if (p.photo) out.push({ url: p.photo, label: p.photoLabel || displayPerson(p.name) });
  const e = portraitOf(p);
  if (e) out.push({ url: e.photo, label: e.photoLabel });
  const fb = fallbackPortrait(p);
  if (fb) out.push({ url: fb.url, label: fb.label });
  return out.filter((x, i) => out.findIndex((y) => y.url === x.url) === i);
}

/** 头像:优先名录 photo,没有再用出演记录本人照、公开头像 */
export const portraitFor = (p: Profile): { url: string; label: string } | undefined => portraitsFor(p)[0];

export interface ProfileIndex {
  all: Map<string, Profile>;
  byEvent: Map<string, string>;
}

const cache = new WeakMap<Place[], ProfileIndex>();
const directories = new WeakMap<Place[], CoserDirectory>();

/** 把公开名录挂到这批展台上;profileIndex(places) 会把名录里的人并进名单。须在首次 profileIndex 之前调用 */
export function bindDirectory(places: Place[], directory: CoserDirectory | undefined): Place[] {
  if (directory) directories.set(places, directory);
  return places;
}

const xHandles = (urls: string[]) => urls.map((u) => (platformFor(u) === 'X' ? handleName(u).toLowerCase() : '')).filter(Boolean);

/** 名录里的人并入已有名单:先按出展 id、再按 X 账号、最后按(无账号冲突的)同名并入;都不是才新建。已有 key 一律不变 */
function mergeDirectory(all: Map<string, Profile>, byEvent: Map<string, string>, places: Place[], directory: CoserDirectory) {
  const events = new Map<string, Appearance>();
  for (const place of places) for (const event of place.entries) events.set(event.id, { place, event });
  const handleKeys = new Map<string, string>();
  const handlesOf = new Map<string, Set<string>>();
  for (const [key, profile] of all) {
    const handles = new Set(accountsFor(profile).filter((a) => a.label === 'X').map((a) => handleName(a.url).toLowerCase()));
    handlesOf.set(key, handles);
    for (const h of handles) if (!handleKeys.has(h)) handleKeys.set(h, key);
  }
  const claimed = new Map<string, Set<string>>();
  const compatible = (key: string, handles: string[]) => {
    const known = handlesOf.get(key) ?? new Set<string>();
    const taken = claimed.get(key);
    if (taken && handles.length && taken.size && !handles.some((h) => taken.has(h))) return false;
    return !handles.length || !known.size || handles.some((h) => known.has(h));
  };
  for (const person of directory.people) {
    const name = canonicalPerson(person.name);
    const base = keyForPerson(name);
    if (!base) continue;
    const handles = xHandles(person.xAccounts);
    const linked = person.appearanceEventIds.map((id) => byEvent.get(id)).filter((k): k is string => !!k && compatible(k, handles));
    let key = linked[0] ?? handles.map((h) => handleKeys.get(h)).find((k): k is string => !!k && compatible(k, handles));
    if (!key && all.has(base) && compatible(base, handles)) key = base;
    if (!key) {
      const free = [base, ...handles.map((h) => `${base}~${h}`)].find((k) => !all.has(k));
      key = free ?? `${base}~${all.size}`;
      all.set(key, { key, name, events: [], homepage: '' });
      handlesOf.set(key, new Set(handles));
    }
    const profile = all.get(key)!;
    const taken = claimed.get(key) ?? claimed.set(key, new Set()).get(key)!;
    for (const h of handles) {
      taken.add(h);
      handlesOf.get(key)?.add(h);
      if (!handleKeys.has(h)) handleKeys.set(h, key);
    }
    for (const id of person.appearanceEventIds) {
      const row = events.get(id);
      if (!row || profile.events.some((a) => a.event.id === id)) continue;
      profile.events.push(row);
      if (!byEvent.has(id)) byEvent.set(id, key);
    }
    // 照片跟着这个人走(已按出展 id / X 账号绑定,不按同名),已有的不覆盖
    if (person.photo && !profile.photo) {
      profile.photo = person.photo;
      profile.photoLabel = person.photoLabel;
      profile.photoSource = person.photoSource;
    }
    if (person.booths) {
      const merged = new Map([...(profile.booths ?? []), ...person.booths].map((b) => [`${b[0]}/${b[1]}`, b]));
      profile.booths = [...merged.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1], 'ja'));
    }
    if (person.followersX !== undefined) {
      if (profile.followersX === undefined || Math.abs(person.followersX) > Math.abs(profile.followersX)) profile.followersX = person.followersX;
      // 有多个账号时接口没说这个数属于哪一个,只用于整个人的标签和排序
      if (handles.length === 1) profile.xCounts = { ...profile.xCounts, [handles[0]]: person.followersX };
    }
    // 名录里的 X 账号就是这个人的公开主页;已有主页的不覆盖
    if (!profile.homepage && !accountsFor(profile).some((a) => a.label === 'X')) profile.homepage = person.xAccounts.find((u) => platformFor(u) === 'X') ?? '';
  }
}

export function profileIndex(places: Place[]): ProfileIndex {
  let index = cache.get(places);
  if (index) return index;
  const pending = new Map<string, { name: string; rows: (Appearance & { account: string })[]; accounts: Set<string> }>();
  for (const place of places) {
    for (const event of place.entries) {
      if (!isNamedPerson(event)) continue;
      const name = canonicalPerson(event.coser);
      const key = keyForPerson(name);
      let data = pending.get(key);
      if (!data) pending.set(key, (data = { name, rows: [], accounts: new Set() }));
      const account = platformFor(event.profile) === 'X' ? cleanProfileURL(event.profile).toLowerCase() : '';
      if (account) data.accounts.add(account);
      data.rows.push({ place, event, account });
    }
  }
  const all = new Map<string, Profile>();
  const byEvent = new Map<string, string>();
  for (const [base, data] of pending) {
    // 同名但核实到不同账号的,分开成两个人
    for (const row of data.rows) {
      const key = data.accounts.size > 1 ? `${base}~${handleName(row.account).toLowerCase() || row.place.id}` : base;
      let profile = all.get(key);
      if (!profile) all.set(key, (profile = { key, name: data.name, events: [], homepage: '' }));
      profile.events.push({ place: row.place, event: row.event });
      byEvent.set(row.event.id, key);
    }
  }
  for (const [name, url] of site.watch) {
    const base = keyForPerson(name);
    const handle = handleName(url).toLowerCase();
    const known = all.get(base) ?? all.get(`${base}~${handle}`);
    if (known) {
      known.homepage = url;
      continue;
    }
    const key = all.has(base) ? `${base}~${handle}` : base;
    all.set(key, { key, name: canonicalPerson(name), events: [], homepage: url });
  }
  const directory = directories.get(places);
  if (directory) mergeDirectory(all, byEvent, places, directory);
  index = { all, byEvent };
  cache.set(places, index);
  return index;
}

/** 出演记录(或只有名字)对应的资料页;没有则 undefined */
export function profileKeyFor(places: Place[], e: { id?: string; coser: string }): string | undefined {
  const { all, byEvent } = profileIndex(places);
  const key = (e.id && byEvent.get(e.id)) || keyForPerson(e.coser);
  return all.has(key) ? key : undefined;
}

/** 出演记录上点得进去、也能收藏的那个人;占位名单和企划没有 */
export function profileOfEvent(places: Place[], e: EventRecord): Profile | undefined {
  const key = isNamedPerson(e) ? profileKeyFor(places, e) : undefined;
  return key ? profileIndex(places).all.get(key) : undefined;
}

export function profileMatches(p: Profile, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  const [reading, aliases] = personMeta(p.name);
  return rankSearch(q, searchTerms(p.name, reading, splitAliases(aliases), accountsFor(p).map((a) => handleName(a.url)))) > 0;
}

// ---- X 粉丝数(热度) ----

/** 这个人某个 X 账号的粉丝数:名录里的优先,其次随包的;没有记录是 null,负数表示只有约数 */
export function followerCount(p: Profile, a: Account): number | null {
  if (a.label !== 'X') return null;
  const key = handleName(a.url).toLowerCase();
  if (p.xCounts && Object.hasOwn(p.xCounts, key)) return p.xCounts[key];
  return Object.hasOwn(site.xFollowers, key) ? site.xFollowers[key] : null;
}

/** 整个人的粉丝数:与原网页一致取粉丝最多的已绑定账号。名录的 followersX 就是网页当前算出的这个值,优先用;没有再查随包的 */
function bestFollowers(p: Profile): number | null {
  if (p.followersX !== undefined) return p.followersX;
  const known = accountsFor(p)
    .map((a) => followerCount(p, a))
    .filter((n): n is number => Number.isInteger(n))
    .sort((a, b) => Math.abs(b) - Math.abs(a));
  return known.length ? known[0] : null;
}

/** 排序用;都没有记录是 -1(排末尾,不是零粉丝) */
export function topFollowers(p: Profile): number {
  const n = bestFollowers(p);
  return n === null ? -1 : Math.abs(n);
}

/** 12345 -> 12.3K;不到 1000 保留三位小数,免得 800 显示成 0.8K 以外的怪数 */
/** 同一个人粉丝最多的 X 账号;没绑 X 或没有记录都返回 null(不显示标签) */
export function followerSummary(profile: Profile): { count: number; approx: boolean } | null {
  const n = bestFollowers(profile);
  return n ? { count: Math.abs(n), approx: n < 0 } : null;
}

export function formatFollowers(count: number): string {
  const k = Math.abs(count) / 1000;
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(count) < 1000 ? 3 : 1 }).format(k)}K`;
}

/** 这个人有没有绑定 X 账号 */
export const hasXAccount = (p: Profile) => accountsFor(p).some((a) => a.label === 'X');

// ---- 国籍 ----

export interface Nationality {
  /** 中文国名,界面按语言翻译 */
  name: string;
  source: string;
}

/**
 * 已核实的国籍。网页把查不到的人默认归「日本(provisional)」,App 不跟:
 * 没有依据、或几条依据互相矛盾的,一律返回 null,界面显示「未核实」。
 */
export function nationalityOf(p: Profile): Nationality | null {
  const found: [string, string][] = [];
  const byName = Object.hasOwn(site.profileNationalities, p.name) ? site.profileNationalities[p.name] : undefined;
  if (byName) found.push([byName[0], byName[1]]);
  for (const a of accountsFor(p)) {
    if (a.label !== 'X') continue;
    const handle = handleName(a.url).toLowerCase();
    if (Object.hasOwn(site.nationalityByProfile, handle)) found.push(site.nationalityByProfile[handle]);
  }
  if (!found.length || new Set(found.map((f) => f[0])).size > 1) return null;
  return { name: found[0][0], source: found[0][1] };
}
