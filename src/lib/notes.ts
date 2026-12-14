// 数据备注里的结构化行:【出场顺序】和【摊位品书】。其余行当普通说明显示。纯函数。
import type { EventRecord } from './types';

const ORDER_LINE = /^【出场顺序】(29|30|31)\s*\|\s*([1-9]\d{0,2})\s*\|\s*([^|\r\n]{1,80})$/;
const MENU_LINE = /^【摊位品书】([^|\r\n]{1,80})\s*\|\s*(https:\/\/[^\s|]+)$/;

export interface OrderEntry {
  day: string;
  /** 第几位 */
  rank: number;
  /** 分组名(场次、舞台等) */
  group: string;
}

const lines = (e: EventRecord) => (e.notes || '').split(/\r?\n/).map((l) => l.trim());

/** 已公布的出场顺序;只认已确认的记录。day 为空取三天。 */
export function publishedOrder(e: EventRecord, day = ''): OrderEntry[] {
  if (e.state !== 'confirmed') return [];
  const found = new Map<string, OrderEntry>();
  for (const line of lines(e)) {
    const m = ORDER_LINE.exec(line);
    if (!m || (day && m[1] !== day)) continue;
    found.set(`${m[1]}|${m[3].trim()}`, { day: m[1], rank: Number(m[2]), group: m[3].trim() });
  }
  return [...found.values()].sort((a, b) => a.day.localeCompare(b.day) || a.group.localeCompare(b.group, 'zh') || a.rank - b.rank);
}

/** 给人看的备注:去掉结构化行 */
export const visibleNotes = (e: EventRecord) =>
  (e.notes || '')
    .split(/\r?\n/)
    .filter((l) => !ORDER_LINE.test(l.trim()) && !l.trim().startsWith('【摊位品书】'))
    .join('\n')
    .trim();

/** 摊位品书(お品書き)链接:[名称, 地址],只收 https 且不带账号密码的 */
export function circleMenus(e: EventRecord): [string, string][] {
  const menus: [string, string][] = [];
  for (const line of lines(e)) {
    const m = MENU_LINE.exec(line);
    if (!m) continue;
    try {
      const u = new URL(m[2]);
      if (u.protocol !== 'https:' || u.username || u.password) continue;
      menus.push([m[1].trim(), u.href]);
    } catch {}
  }
  return menus;
}

/** 同一展台里按「先看具体时间,再看出场顺序」排的键;都没有的排最后 */
export function timelineKey(e: EventRecord, day: string): [string, string] {
  const times =
    e.state === 'confirmed'
      ? e.slots
          .map((s) => /^(29|30|31) (\d{1,2}:\d{2})-/.exec(s))
          .filter((m): m is RegExpExecArray => !!m && (!day || m[1] === day))
          .map((m) => `${m[1]} ${m[2].padStart(5, '0')}`)
          .sort()
      : [];
  const seq = publishedOrder(e, day)[0];
  const d = [times[0]?.slice(0, 2), seq?.day].filter((x): x is string => !!x).sort()[0] || '99';
  return [d, d === times[0]?.slice(0, 2) ? `0 ${times[0].slice(3)}` : d === seq?.day ? `1 ${seq.group} ${String(seq.rank).padStart(3, '0')}` : '2'];
}

export const compareTimeline = (a: EventRecord, b: EventRecord, day: string) => {
  const x = timelineKey(a, day);
  const y = timelineKey(b, day);
  return x[0].localeCompare(y[0]) || x[1].localeCompare(y[1], 'zh');
};
