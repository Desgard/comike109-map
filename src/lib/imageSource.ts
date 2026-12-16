// 一张图的公开来源页:图片查看器里「打开图片来源」跳去的地方。纯函数,tests/imageSource.test.ts 里有测试。
// 只返回能和这张图对上的页面(名录登记的来源、图片地址里自带的账号、同一条记录里说得通的帖子或主页);对不上就返回空串,不猜账号。
import { accountsFor, fallbackPortrait, handleName, platformFor, type Profile } from './profiles';
import { site } from './site';
import type { EventRecord } from './types';

const parse = (raw: string | undefined): URL | undefined => {
  try {
    const u = new URL(raw ?? '');
    return u.protocol === 'https:' && !u.username && !u.password ? u : undefined;
  } catch {
    return undefined;
  }
};
const host = (u: URL) => u.hostname.replace(/^www\./, '');

/** X 帖子链接的发帖账号(小写);不是帖子返回空串 */
function postAuthor(raw: string): string {
  const u = parse(raw);
  if (!u || !['x.com', 'twitter.com'].includes(host(u))) return '';
  return /^\/(\w{1,30})\/status\/\d+/.exec(u.pathname)?.[1].toLowerCase() ?? '';
}
const xProfile = (raw: string): string => (platformFor(raw) === 'X' ? handleName(raw).toLowerCase() : '');

/** 只看图片地址就能确定的来源 */
export function sourceFromImageUrl(url: string): string {
  const u = parse(url);
  if (!u) return '';
  // 名录网站转存的 X 头像,文件名就是「账号-哈希」
  if (u.hostname === 'c109-cos-photo-watch.mellowcastle64.chatgpt.site') {
    const handle = /^\/portrait-x\/(\w{1,30})-[0-9a-f]+\.\w+$/.exec(u.pathname)?.[1];
    if (handle) return `https://x.com/${handle}`;
  }
  if (u.hostname === 'cdn.bsky.app') {
    const did = /\/(did:plc:[a-z0-9]+)\//.exec(u.pathname)?.[1];
    if (did) return `https://bsky.app/profile/${did}`;
  }
  if (u.hostname === 'i.ytimg.com') {
    const id = /^\/vi\/([\w-]{6,})\//.exec(u.pathname)?.[1];
    if (id) return `https://www.youtube.com/watch?v=${id}`;
  }
  for (const [image, , credit] of Object.values(site.crossPlatformPortraits)) if (image === url) return credit;
  for (const [image, credit] of Object.values(site.recentPublicAvatars)) if (image === url) return credit;
  return '';
}

type ImageFields = Pick<EventRecord, 'photo' | 'photoLabel' | 'characterImage' | 'characterImageLabel' | 'source' | 'profile' | 'reference'>;

/** 出演/活动记录上的一张图(photo 或 characterImage)的来源 */
export function eventImageSource(url: string, e: ImageFields): string {
  const direct = sourceFromImageUrl(url);
  if (direct) return direct;
  const u = parse(url);
  if (!u || (url !== e.photo && url !== e.characterImage)) return '';
  const own = url === e.photo;
  const label = (own ? e.photoLabel : e.characterImageLabel) || '';
  const person = xProfile(e.profile);
  const author = postAuthor(e.source);
  if (u.hostname === 'pbs.twimg.com') {
    if (u.pathname.startsWith('/profile_images/')) return own && person && !/官方/.test(label) ? e.profile : '';
    if (!u.pathname.startsWith('/media/') || !author) return '';
    // 本人的图只认本人发的帖;官方图、宣传图只认别的(官方)账号发的帖
    if (/本人/.test(label)) return author === person ? e.source : '';
    if (/官方|宣传|海报|阵容/.test(label)) return author !== person ? e.source : '';
    return '';
  }
  // 站点自己托管的图:同一域名的公告页或资料页
  for (const page of [e.source, e.reference, e.profile]) {
    const p = parse(page);
    if (p && host(p) === host(u) && !['x.com', 'twitter.com'].includes(host(p))) return page;
  }
  return '';
}

/** 展台页里的图(含合图):在这个展台的记录里找用了这张图的那一条 */
export function placeImageSource(url: string, entries: ImageFields[]): string {
  for (const e of entries) {
    if (e.photo !== url && e.characterImage !== url) continue;
    const found = eventImageSource(url, e);
    if (found) return found;
  }
  return sourceFromImageUrl(url);
}

/** Coser 头像的来源:名录登记的 photoSource、回退头像的出处页,或用了这张图的出演记录 */
export function portraitSource(url: string, p: Profile): string {
  if (url === p.photo && parse(p.photoSource)) return p.photoSource!;
  const fallback = fallbackPortrait(p);
  if (fallback?.url === url && parse(fallback.credit)) return fallback.credit;
  const found = placeImageSource(url, p.events.map((a) => a.event));
  if (found) return found;
  if (url === p.photo && /X 头像/.test(p.photoLabel ?? '') && parse(url)?.pathname.startsWith('/profile_images/')) {
    const x = accountsFor(p).filter((a) => a.label === 'X');
    if (x.length === 1) return x[0].url;
  }
  return '';
}

/** 菜单里显示的去处:X / Instagram / TikTok 主页或帖子写 @账号,其余写域名 */
export function sourceName(raw: string): string {
  const u = parse(raw);
  if (!u) return '';
  const author = /^\/(\w{1,30})\/status\/\d+/.exec(u.pathname)?.[1];
  if (author && ['x.com', 'twitter.com'].includes(host(u))) return `@${author}`;
  const platform = platformFor(raw);
  if (platform === 'X' || platform === 'Instagram') return `@${handleName(raw)}`;
  if (platform === 'TikTok') return u.pathname.split('/')[1];
  return host(u);
}
