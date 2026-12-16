// 企业展台的官方品书与现场商品:/api/cosers 的 enterpriseGoods(可选字段),按区 + 摊号挂到展台上。纯函数,tests/goods.test.ts 覆盖。
import { activeOn } from './model';
import type { EventRecord, Place } from './types';

export interface EnterpriseGood {
  id: string;
  title: string;
  brand: string;
  hall: string;
  booth: string;
  dates: string[];
  state: string;
  notes: string;
  /** 官方商品页或品书(https) */
  source: string;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const httpsUrl = (v: unknown): string => {
  try {
    const u = new URL(text(v));
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
};

/** 接口 / 缓存 / 内置的 enterpriseGoods。字段不存在返回 undefined(旧接口、旧缓存);存在但为空返回 [] */
export function parseGoods(input: unknown): EnterpriseGood[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: EnterpriseGood[] = [];
  for (const r of input as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue;
    const good: EnterpriseGood = {
      id: text(r.id), title: text(r.title), brand: text(r.brand), hall: text(r.hall), booth: text(r.booth),
      dates: Array.isArray(r.dates) ? r.dates.filter((d): d is string => typeof d === 'string') : [],
      state: text(r.state), notes: text(r.notes), source: httpsUrl(r.source),
    };
    // 没有摊号对不上展台,没有来源不显示
    if (!good.id || !good.title || !good.booth || !good.source || !/^(west|south)/.test(good.hall)) continue;
    out.push(good);
  }
  return out;
}

const region = (hall: string) => (hall.startsWith('west') ? 'west' : hall.startsWith('south') ? 'south' : '');

/** 这个展台当天可显示的商品条目(只显示已确认的) */
export function goodsFor(place: Pick<Place, 'kind' | 'hall' | 'booth'>, goods: readonly EnterpriseGood[], day: string): EnterpriseGood[] {
  if (place.kind !== 'corp' || !place.booth) return [];
  return goods.filter((g) => g.state === 'confirmed' && g.booth === place.booth && region(g.hall) === region(place.hall) && (!day || !g.dates.length || g.dates.includes(day)));
}

export type Picture = [caption: string, url: string];

/** 官方页面上的商品图(与原网页 c109GoodsPictures 同一份),按条目 id */
const PICTURES: Record<string, Picture[]> = {
  'perks-august-c109-merch': [['AUGUST 2027 挂历', 'https://august-soft.com/event/c109/zoom/zoom_01c.png'], ['AUGUST A4 文件夹四件套', 'https://august-soft.com/event/c109/zoom/zoom_03.png']],
  'perks-aquaplus-c109-merch': [['《WHITE ALBUM2》15 周年黑胶', 'https://aquaplus.jp/c109/images/wa2_analog_record.jpg'], ['《传颂之物》露露缇耶复制原画', 'https://aquaplus.jp/c109/images/fukusei_rulutieh2026.jpg'], ['《ToHeart2》柚原木实立牌', 'https://aquaplus.jp/c109/images/th2_acs_bustup_konomi.jpg']],
  'perks-yostar-c109-merch': [['《星塔旅人》C109 周边套装', 'https://s-webjpstatic.yo-star.com/wp-content/uploads/2026/12/C109_set_nova.jpg'], ['《碧蓝档案》周边套装', 'https://s-webjpstatic.yo-star.com/wp-content/uploads/2026/12/P1078828-1280x853.jpg']],
  'perks-gryphline-arknights-c109-merch': [['《明日方舟》B2 挂画', 'https://s-webjpstatic.yo-star.com/wp-content/uploads/2026/11/P1077927.jpg'], ['《明日方舟》亚克力板', 'https://s-webjpstatic.yo-star.com/wp-content/uploads/2026/11/P1077959.jpg']],
};

export const goodsPictures = (id: string): Picture[] => PICTURES[id] ?? [];

/** 活动 / 特典记录自带的品书图(原网页同一条件:商品类记录上的 photo) */
export function eventProductPicture(e: EventRecord): Picture | null {
  if (e.state === 'cancelled' || !e.photo || !(e.character === '商品' || /^perks-.*(?:goods|merch|oshinagaki)/i.test(e.id))) return null;
  return [e.photoLabel, e.photo];
}

/** 已在品书区显示的条目,不在「活动」里再列一遍 */
export const withoutShownGoods = (entries: EventRecord[], shown: readonly EnterpriseGood[], day: string): EventRecord[] => {
  const ids = new Set(shown.map((g) => g.id));
  return ids.size ? entries.filter((e) => !(ids.has(e.id) && activeOn(e, day))) : entries;
};
