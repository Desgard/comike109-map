import { type EnterpriseGood, parseGoods } from './goods';
// Web「公开 Coser 名录」(/api/cosers):名单里的人及其已确认出展记录 id。纯函数。
// 没有出展 id 的人只在名单,不在出演;不同人即使同艺名也按 X 账号区分,不只按姓名合并。

/** 按公开 X 账号关联到的同人摊位:[日期 29/30/31, 桌号(含 a/b), 馆 id(可空), 社团名]。只表示账号对得上,不表示本人到场或出演。 */
export type PersonBooth = [day: string, code: string, hall: string, circle: string];

export interface DirectoryPerson {
  name: string;
  /** 旧接口/旧缓存没有;没有关联时整个字段不出现 */
  booths?: PersonBooth[];
  /** 这个人粉丝最多的 X 账号的粉丝数(与原网页同一份数据);负数是约数,缺省不代表 0 */
  followersX?: number;
  /** X 账号主页链接(小写化比较) */
  xAccounts: string[];
  /** 连接 /api/events 里的 event.id */
  appearanceEventIds: string[];
  /** 已核实的本人单人照(仅 HTTPS);没有就不显示图 */
  photo?: string;
  photoLabel?: string;
  /** 照片的公开来源页(不是图片地址) */
  photoSource?: string;
}

/** 同人摊位关联(接口的 circleBooths 压成元组):[コミケラボ社团编号, X 账号, 标志位, ...品书链接]。
 *  标志位 1 = Coser 相关资料,2 = 协作者已核对账号。两者都不表示本人确认到场。 */
export type CircleLink = [id: number, x: string, flags: number, ...menus: string[]];

export interface CoserDirectory {
  /** 缓存写出后读回仍要过 parseCosers,所以一直保留 */
  schemaVersion: 1;
  people: DirectoryPerson[];
  /** 原出展数据更新时间 */
  eventsUpdated: string;
  /** 旧接口/旧缓存没有这一段,调用方回退到内置的 */
  circles?: CircleLink[];
  /** 企业展台品书与现场商品;旧接口/旧缓存没有这一段 */
  goods?: EnterpriseGood[];
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && !!s.trim()) : []);

const httpsUrl = (v: unknown): string => {
  if (typeof v !== 'string') return '';
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
};
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** 读接口的 circleBooths(对象)或缓存/内置的 circles(元组);都没有或全部无效时返回 undefined */
export function parseCircleLinks(input: { circleBooths?: unknown; circles?: unknown }): CircleLink[] | undefined {
  const out: CircleLink[] = [];
  const add = (id: number, handle: unknown, flags: number, menus: unknown[]) => {
    if (!Number.isSafeInteger(id) || id <= 0) return;
    const x = text(handle);
    out.push([id, /^\w{1,30}$/.test(x) ? x : '', flags & 3, ...menus.map(httpsUrl).filter(Boolean)]);
  };
  if (Array.isArray(input.circleBooths)) {
    for (const r of input.circleBooths as Record<string, unknown>[]) {
      const id = /^circle:(\d+)$/.exec(text(r?.id))?.[1];
      if (!id) continue;
      add(Number(id), r.xHandle, (r.coserCandidate === true ? 1 : 0) | (r.accountStatus === 'contributor_reviewed' ? 2 : 0), Array.isArray(r.menuSources) ? r.menuSources : []);
    }
  } else if (Array.isArray(input.circles)) {
    for (const r of input.circles as unknown[]) if (Array.isArray(r)) add(r[0], r[1], Number(r[2]) || 0, r.slice(3));
  }
  return out.length ? out : undefined;
}

const personBooth = (day: unknown, code: unknown, hall: unknown, circle: unknown): PersonBooth | undefined => {
  const c = text(code).normalize('NFKC');
  if (!/^(29|30|31)$/.test(text(day)) || !/^[A-Za-zぁ-んァ-ン]\d{2}(?:ab|a|b)?$/.test(c)) return undefined;
  return [text(day), c, /^(e[1237]|[ws][12])$/.test(text(hall)) ? text(hall) : '', text(circle)];
};

/** 接口的 circleBooths -> id 到摊位;人物用 circleBoothIds 引用 */
function boothsById(input: unknown): Map<string, PersonBooth> {
  const out = new Map<string, PersonBooth>();
  if (!Array.isArray(input)) return out;
  for (const r of input as Record<string, unknown>[]) {
    const id = text(r?.id);
    const booth = id && personBooth(/^2026-12-(\d{2})$/.exec(text(r.date))?.[1], r.boothCode, r.hall, r.circleName);
    if (booth) out.set(id, booth);
  }
  return out;
}

/** 解析接口/缓存/内置的名录;schemaVersion 不是 1 或结构不对时抛错,调用方保留已有名录 */
export function parseCosers(input: unknown): CoserDirectory {
  const d = input as { schemaVersion?: unknown; people?: unknown; eventsUpdated?: unknown } | null;
  if (!d || d.schemaVersion !== 1 || !Array.isArray(d.people)) throw new Error('名录格式不对');
  const people: DirectoryPerson[] = [];
  const byId = boothsById((d as { circleBooths?: unknown }).circleBooths);
  for (const r of d.people as Record<string, unknown>[]) {
    if (!r || typeof r.name !== 'string' || !r.name.trim()) continue;
    const person: DirectoryPerson = { name: r.name.trim(), xAccounts: strings(r.xAccounts), appearanceEventIds: strings(r.appearanceEventIds) };
    const photo = httpsUrl(r.photo);
    if (photo) {
      person.photo = photo;
      if (text(r.photoLabel)) person.photoLabel = text(r.photoLabel);
      const source = httpsUrl(r.photoSource);
      if (source) person.photoSource = source;
    }
    // 接口给 circleBoothIds,缓存和内置的已经压成 booths
    const booths = Array.isArray(r.circleBoothIds)
      ? strings(r.circleBoothIds).map((id) => byId.get(id))
      : Array.isArray(r.booths)
        ? (r.booths as unknown[]).map((b) => (Array.isArray(b) ? personBooth(b[0], b[1], b[2], b[3]) : undefined))
        : [];
    const valid = booths.filter((b): b is PersonBooth => !!b);
    if (valid.length) person.booths = valid;
    if (Number.isSafeInteger(r.followersX) && r.followersX !== 0) person.followersX = r.followersX as number;
    people.push(person);
  }
  if (!people.length) throw new Error('名录为空');
  const circles = parseCircleLinks(d as { circleBooths?: unknown; circles?: unknown });
  // 接口叫 enterpriseGoods,本机缓存写出来叫 goods
  const raw = d as { enterpriseGoods?: unknown; goods?: unknown };
  const goods = parseGoods(raw.enterpriseGoods ?? raw.goods);
  return { schemaVersion: 1, people, eventsUpdated: typeof d.eventsUpdated === 'string' ? d.eventsUpdated : '', ...(circles ? { circles } : {}), ...(goods ? { goods } : {}) };
}

/** 有没有后加的人物字段;旧版本写的缓存里一项都没有 */
const hasExtras = (d: CoserDirectory) => d.people.some((p) => p.booths || p.followersX);

/** 新名录能不能替换当前的:出展数据时间不更旧即可(同一时间下人物映射也可能变);
 *  但同一时间的旧版本缓存(缺后加字段)不能盖掉内置的 */
export const acceptsCosers = (next: CoserDirectory, current: CoserDirectory) => {
  const a = Date.parse(next.eventsUpdated);
  const b = Date.parse(current.eventsUpdated);
  if (Number.isNaN(a) || Number.isNaN(b)) return true;
  if (a === b && hasExtras(current) && !hasExtras(next)) return false;
  return a >= b;
};

/** 名录内容是否相同(用来避免无谓的重绘和写缓存) */
export const sameCosers = (a: CoserDirectory, b: CoserDirectory) => a.eventsUpdated === b.eventsUpdated && JSON.stringify(a.people) === JSON.stringify(b.people) && JSON.stringify(a.circles) === JSON.stringify(b.circles) && JSON.stringify(a.goods) === JSON.stringify(b.goods);
