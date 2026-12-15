// 「资料」页「关于作者」:顺序就是显示顺序。名字是专名,各语言不翻译。
import { site } from './site';

export interface Author {
  id: 'taki' | 'donggua' | 'clantri';
  name: string;
  /** [链接名, 地址] */
  links: [string, string][];
}

export const AUTHORS: Author[] = [
  { id: 'taki', name: 'TAKI', links: site.ownerLinks },
  {
    // 抄自本人的聚合页 https://link3.cc/toari
    id: 'donggua',
    name: '冬瓜',
    links: [
      ['小红书', 'https://xhslink.com/m/5LSWFjyOpvy'],
      ['抖音', 'https://v.douyin.com/0oSwiRgZMwM'],
      ['Instagram', 'https://www.instagram.com/toari.photo/'],
      ['TikTok', 'https://www.tiktok.com/@toari.photo'],
      ['Threads', 'https://www.threads.com/@toari.photo'],
    ],
  },
  {
    id: 'clantri',
    name: 'ClanTri',
    links: [
      ['X', 'https://x.com/clantrii'],
      ['小红书', 'https://www.xiaohongshu.com/user/profile/652f8ca7000000002a0344ab'],
    ],
  },
];

/** 两两一行,供「资料」页的两列列表用 */
export const pairs = <T,>(items: T[]): T[][] => Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => items.slice(i * 2, i * 2 + 2));
