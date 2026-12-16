// 使用统计里唯一主动上报的内容:页面名。只看路由模板,不带参数(展台、Coser、搜索词都不上报)。
const SCREENS: Record<string, string> = {
  '': 'booths',
  map: 'map',
  favorites: 'favorites',
  info: 'info',
  'place/[id]': 'booth_detail',
  'coser/[key]': 'coser_detail',
  tour: 'tour',
};

/** useSegments() 的结果 → 页面名;认不出的路由返回 undefined(不上报) */
export const screenName = (segments: string[]): string | undefined => SCREENS[segments.filter((s) => s !== '(tabs)' && s !== 'index').join('/')];
