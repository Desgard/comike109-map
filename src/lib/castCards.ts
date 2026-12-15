// 「出演」Tab:把出演记录按 Coser 合并成一张卡,卡内按日期罗列全部条目。纯函数,tests/castCards.test.ts 里有测试。
import { activeOn, chineseRole, isActiveState, isPerk, isPin, isProgram } from './model';
import { personKeys, sortBy, type CosSort } from './search';
import type { EventRecord, Place } from './types';

/** 卡内一条:某人在某展台某天的一次出演(同天同角色去重) */
export interface CastItem {
  key: string;
  /** 原始 Coser 名 */
  coser: string;
  place: Place;
  /** 日期('29'/'30'/'31');空串是日期待公布 */
  date: string;
  /** 中文角色名(没有中文名时是原名);空串是角色待公布 */
  role: string;
  /** 角色原名 */
  original: string;
  /** 当天已公布的时段,如 '10:00-11:00',已排序 */
  times: string[];
  photo: string;
  /** 来源出演记录 id */
  eventId: string;
  /** 这条记录对应的人;没有资料页 key 时为空 */
  who?: CastIdentity;
}

export interface CastCard {
  key: string;
  name: string;
  photo: string;
  /** 头像候选,按优先级(加载失败顺次回退) */
  photos: string[];
  /** 资料页 key;没有则点不进详情、也不能收藏 */
  profileKey?: string;
  items: CastItem[];
}

export interface CastIdentity {
  /** 头像候选(按优先级);没有可信图就为空 */
  photos?: string[];
  /** 资料页 key */
  key?: string;
  name?: string;
}

const NO_TIME = '99:99';

const slotTime = (slot: string) => slot.replace(/^\d+ /, '');
const startOf = (item: CastItem) => item.times[0]?.split('-')[0].padStart(5, '0') ?? NO_TIME;

/** 条目顺序:日期(待公布排最后)、开始时间(没时段排最后)、展台、角色 */
export function compareItems(a: CastItem, b: CastItem): number {
  const da = a.date || '99';
  const db = b.date || '99';
  return da.localeCompare(db) || startOf(a).localeCompare(startOf(b)) || a.place.id.localeCompare(b.place.id) || a.role.localeCompare(b.role) || a.key.localeCompare(b.key);
}

/** 展开出演记录为条目;day 非空时只留当天(以及日期待公布的)。同人同展台同天同角色合并时段。 */
export function castItems(places: Place[], day: string, identify: (e: EventRecord) => CastIdentity | undefined = () => undefined): CastItem[] {
  const items = new Map<string, CastItem>();
  for (const place of places) {
    for (const e of place.entries) {
      if (isPin(e) || isPerk(e) || isProgram(e) || !isActiveState(e) || !activeOn(e, day)) continue;
      const who = identify(e);
      const dates = e.dates.length ? (day ? [day] : e.dates) : [''];
      for (const date of dates) {
        const role = chineseRole(e) || e.character;
        const key = `${place.id}|${who?.key ?? e.coser}|${date}|${e.character}`;
        const times = e.slots.filter((s) => date && s.startsWith(date + ' ')).map(slotTime);
        const item = items.get(key);
        if (item) {
          item.times = [...new Set([...item.times, ...times])].sort();
          item.photo ||= e.photo;
        } else {
          items.set(key, { key, coser: e.coser, place, date, role, original: e.character, times: [...new Set(times)].sort(), photo: e.photo, eventId: e.id, who });
        }
      }
    }
  }
  return [...items.values()];
}

/**
 * 按人聚合:有资料页 key 的按 key 合并(同一人的别名写法已在 key 里归一,同名不同账号则是不同 key);
 * 没有 key 的只在名字完全相同时才合并。卡片按 Coser 名排序(与原列表一致),同名次序保持首次出现的先后。
 */
export function groupCasts(items: CastItem[], sort: CosSort, followers: (card: CastCard) => number = () => 0): CastCard[] {
  const cards = new Map<string, CastCard>();
  for (const item of items) {
    const who = item.who;
    const key = who?.key ? `p:${who.key}` : `n:${item.coser}`;
    let card = cards.get(key);
    if (!card) cards.set(key, (card = { key, name: who?.name || item.coser, photo: '', photos: [], profileKey: who?.key, items: [] }));
    card.items.push(item);
  }
  for (const card of cards.values()) {
    card.items.sort(compareItems);
    // 只用这个人自己的头像;出演记录上的图可能是海报或多人照,不兜底
    card.photos = card.items.find((i) => i.who?.photos?.length)?.who?.photos ?? [];
    card.photo = card.photos[0] ?? '';
  }
  // 先按最早条目定个稳定的先后,再按名字排序(排序本身稳定)
  const ordered = [...cards.values()].sort((a, b) => compareItems(a.items[0], b.items[0]));
  if (sort === 'followers') {
    // X 粉丝数从多到少(缺失/0 排最后),并列按名字 A–Z;排序稳定
    const counts = new Map(ordered.map((c) => [c, Math.max(0, followers(c))]));
    return sortBy(ordered, (c) => personKeys(c.name), 'az').sort((a, b) => counts.get(b)! - counts.get(a)!);
  }
  return sortBy(ordered, (c) => personKeys(c.name), sort);
}

/** 条目所在的日期分组,保持传入顺序(条目已按日期排序) */
export function groupByDate(items: CastItem[]): { date: string; items: CastItem[] }[] {
  const out: { date: string; items: CastItem[] }[] = [];
  for (const item of items) {
    const last = out[out.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else out.push({ date: item.date, items: [item] });
  }
  return out;
}
