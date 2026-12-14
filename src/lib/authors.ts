// 「资料」页「关于作者」:顺序就是显示顺序。名字是专名,各语言不翻译。
import { site } from './site';

export interface Author {
  id: 'taki' | 'donggua';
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
];
