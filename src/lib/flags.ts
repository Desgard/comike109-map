// 国别 → 像素国旗。数据里的国名是中文简体(日本/中国/韩国/马来西亚…),没有对应像素旗的返回 null,界面退回国名文字。
import art from '../art/flags.json';

export const FLAG_COLS = 12;
export const FLAG_ROWS = 8;

const flags = art.flags as Record<string, string[]>;
const palette = art.palette as Record<string, string>;

export const flagCountries = Object.keys(flags);

/** 该国的像素旗(每格一个色键);没有则 null */
export function flagRows(country: string): string[] | null {
  return Object.hasOwn(flags, country) ? flags[country] : null;
}

/** 按颜色合并成 SVG path:[[填充色, path d]] */
export function flagPaths(country: string): (readonly [string, string])[] | null {
  const rows = flagRows(country);
  if (!rows) return null;
  return Object.entries(palette)
    .map(([key, fill]) => [fill, rows.flatMap((row, y) => [...row].map((ch, x) => (ch === key ? `M${x} ${y}h1v1h-1z` : ''))).join('')] as const)
    .filter(([, d]) => d);
}
