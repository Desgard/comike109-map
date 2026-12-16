// Coser 本人公告的「在摊时段」。规则与原网页 verifiedBoothPresence 一致,纯函数。
// 只认:已确认的同人摊位记录 + 原帖是本人的 X / Instagram 单条帖子 + 时段已写成结构化形式。不推断时间。
import type { EventRecord } from './types';

export type DayPart = 'am' | 'noon' | 'pm' | 'evening';
export type Activity = 'signSale' | 'autograph' | 'distribute';
export type Presence =
  | { day: string; start: string; end?: string }
  | { day: string; part: DayPart; activity?: Activity };

const POST = /^https:\/\/(?:x\.com\/[a-z0-9_]{1,15}\/status\/[0-9]{15,22}|(?:www\.)?instagram\.com\/(?:p|reel)\/[a-z0-9_-]+)\/?(?:\?[^#]*)?$/i;
const SLOT = /^(29|30|31) ((?:[01]\d|2[0-3]):[0-5]\d)(?:-((?:[01]\d|2[0-3]):[0-5]\d))?$/;
const LINE = /^本人公开在摊时段[：:]12\/(29|30|31) (上午|中午|下午|傍晚)(?: · (签售|签名|頒布))?。?$/;
const PARTS: Record<string, DayPart> = { 上午: 'am', 中午: 'noon', 下午: 'pm', 傍晚: 'evening' };
const ACTIVITIES: Record<string, Activity> = { 签售: 'signSale', 签名: 'autograph', 頒布: 'distribute' };

/** 这条记录里本人公告的在摊时段;day 为空取三天。没有就是空数组。 */
export function boothPresence(e: EventRecord, day = ''): Presence[] {
  if (e.hall !== 'circle' || e.state !== 'confirmed' || !e.booth || /作品寄售|仅委托/.test(e.character) || !POST.test(e.source)) return [];
  const found = new Map<string, Presence>();
  const add = (p: Presence) => {
    if ((!day || day === p.day) && e.dates.includes(p.day)) found.set(JSON.stringify(p), p);
  };
  for (const s of e.slots) {
    const m = SLOT.exec(s);
    if (m) add(m[3] ? { day: m[1], start: m[2], end: m[3] } : { day: m[1], start: m[2] });
  }
  for (const line of e.notes.split(/\r?\n/)) {
    const m = LINE.exec(line.trim());
    if (m) add(m[3] ? { day: m[1], part: PARTS[m[2]], activity: ACTIVITIES[m[3]] } : { day: m[1], part: PARTS[m[2]] });
  }
  // 这一条的公告早于结构化写法,原网页也是按 id + 原帖 + 备注原句单独认的;任何一项变了就不再显示
  if (e.id === 'circle-sakuragun-d2' && e.source === 'https://x.com/sakura_gunn/status/2132383588540940467' && e.notes.includes('本人公告下午在该合作摊位签名')) {
    add({ day: '30', part: 'pm', activity: 'signSale' });
  }
  return [...found.values()];
}

export const hasPresence = (entries: readonly EventRecord[], day: string) => entries.some((e) => boothPresence(e, day).length > 0);

export interface PresenceWords {
  from: (time: string) => string;
  parts: Record<DayPart, string>;
  activities: Record<Activity, string>;
}

export function presenceText(p: Presence, words: PresenceWords): string {
  if ('part' in p) return `12/${p.day} ${words.parts[p.part]}${p.activity ? ` · ${words.activities[p.activity]}` : ''}`;
  return `12/${p.day} ${p.end ? `${p.start}–${p.end}` : words.from(p.start)}`;
}
