// Coser 资料:按人归并出演、整理公开账号。移植自原网页。纯函数。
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

export const personMeta = (name: string): string[] =>
  Object.entries(site.peopleSearch).find(([k]) => fold(k) === fold(name))?.[1] ?? [];

const platformOrder = ['X', 'Instagram', '小红书', 'B站', '抖音', 'TikTok', 'YouTube', '微博'];

export function accountsFor(p: Profile): Account[] {
  const links: [string, string][] = [
    ...(Object.hasOwn(site.checkedSocials, p.name) ? site.checkedSocials[p.name] : []),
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

export interface ProfileIndex {
  all: Map<string, Profile>;
  byEvent: Map<string, string>;
}

const cache = new WeakMap<Place[], ProfileIndex>();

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
