// Web「公开 Coser 名录」(/api/cosers):名单里的人及其已确认出展记录 id。纯函数。
// 没有出展 id 的人只在名单,不在出演;不同人即使同艺名也按 X 账号区分,不只按姓名合并。

export interface DirectoryPerson {
  name: string;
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

export interface CoserDirectory {
  /** 缓存写出后读回仍要过 parseCosers,所以一直保留 */
  schemaVersion: 1;
  people: DirectoryPerson[];
  /** 原出展数据更新时间 */
  eventsUpdated: string;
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

/** 解析接口/缓存/内置的名录;schemaVersion 不是 1 或结构不对时抛错,调用方保留已有名录 */
export function parseCosers(input: unknown): CoserDirectory {
  const d = input as { schemaVersion?: unknown; people?: unknown; eventsUpdated?: unknown } | null;
  if (!d || d.schemaVersion !== 1 || !Array.isArray(d.people)) throw new Error('名录格式不对');
  const people: DirectoryPerson[] = [];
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
    people.push(person);
  }
  if (!people.length) throw new Error('名录为空');
  return { schemaVersion: 1, people, eventsUpdated: typeof d.eventsUpdated === 'string' ? d.eventsUpdated : '' };
}

/** 新名录能不能替换当前的:出展数据时间不更旧即可(同一时间下人物映射也可能变) */
export const acceptsCosers = (next: CoserDirectory, current: CoserDirectory) => {
  const a = Date.parse(next.eventsUpdated);
  const b = Date.parse(current.eventsUpdated);
  return Number.isNaN(a) || Number.isNaN(b) ? true : a >= b;
};

/** 名录内容是否相同(用来避免无谓的重绘和写缓存) */
export const sameCosers = (a: CoserDirectory, b: CoserDirectory) => a.eventsUpdated === b.eventsUpdated && JSON.stringify(a.people) === JSON.stringify(b.people);
