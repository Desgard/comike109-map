import { Platform } from 'react-native';
// 动漫像素风配色。只做一套浅色:像素描边和色块是按奶油底设计的。
export const theme = {
  bg: '#FFF3E4',
  card: '#FFFDF8',
  sunken: '#F4E4D6',
  ink: '#2A1E4A',
  sub: '#655687',
  accent: '#E5316B',
  pink: '#FF8FB1',
  yellow: '#FFC94A',
  star: '#E39A00',
  west: '#3B52CC',
  south: '#0B7A66',
  other: '#7B47B8',
  cos: '#08767F',
  free: '#9C5200',
  photo: '#8E35B4',
  event: '#3B52CC',
  floor: '#FFFBF0',
  grid: '#F0E2CC',
  booth: '#D8CFE3',
  gift: '#1F8A5B',
};

export type Theme = typeof theme;

// 安卓按注册的字体族名引用,iOS 按字体文件里的 PostScript 名引用
export const FONT = Platform.OS === 'ios' ? 'Fusion-Pixel-12px-Prop-zh-Hans-Regular' : 'FusionPixel';
/** 像素字号:最小 14,手机上看得清 */
export const size = { small: 14, body: 16, large: 19, title: 24, hero: 30 };

export const hallColor = (hall: string) =>
  hall.startsWith('west') ? theme.west : hall.startsWith('south') ? theme.south : theme.other;
