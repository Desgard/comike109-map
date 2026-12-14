// 像素风基础件:字体、缺角描边框、点阵图标和吉祥物。
import { type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, type TextProps, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import sprites from '../art/sprites.json';
import { FONT, size, theme } from '../theme';

/** 全应用统一用它显示文字。只有常规字重,强调靠字号和颜色(假粗体会糊掉像素)。 */
export function Txt({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.text, style]} />;
}

export function PixelInput({ style, ...props }: TextInputProps) {
  return <TextInput placeholderTextColor={theme.sub} {...props} style={[styles.text, style]} />;
}

/** 四角各缺一个像素的描边框,可带右下硬阴影。 */
export function PixelBox(props: {
  children?: ReactNode;
  color?: string;
  border?: string;
  shadow?: boolean;
  unit?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { color = theme.card, border = theme.ink, unit: u = 3 } = props;
  const edge = { position: 'absolute', backgroundColor: border } as const;
  const shade = { position: 'absolute', backgroundColor: theme.ink, opacity: 0.22 } as const;
  return (
    <View style={[{ padding: u }, props.shadow && { marginRight: u, marginBottom: u }, props.style]}>
      {props.shadow ? (
        <>
          <View style={[shade, { left: u * 2, right: -u, bottom: -u, height: u }]} />
          <View style={[shade, { right: -u, top: u * 2, bottom: 0, width: u }]} />
        </>
      ) : null}
      <View style={{ position: 'absolute', left: u, right: u, top: u, bottom: u, backgroundColor: color }} />
      <View style={[edge, { left: u, right: u, top: 0, height: u }]} />
      <View style={[edge, { left: u, right: u, bottom: 0, height: u }]} />
      <View style={[edge, { top: u, bottom: u, left: 0, width: u }]} />
      <View style={[edge, { top: u, bottom: u, right: 0, width: u }]} />
      <View style={props.contentStyle}>{props.children}</View>
    </View>
  );
}

export type IconName = keyof typeof sprites.icons;

const pathOf = (rows: string[], match: (ch: string) => boolean) =>
  rows.flatMap((row, y) => [...row].map((ch, x) => (match(ch) ? `M${x} ${y}h1v1h-1z` : ''))).join('');

const iconPaths = Object.fromEntries(Object.entries(sprites.icons).map(([name, rows]) => [name, pathOf(rows, (c) => c === '#')]));

export function Icon({ name, size: s = 24, color = theme.ink }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={s} height={s} viewBox="0 0 12 12">
      <Path d={iconPaths[name]} fill={color} />
    </Svg>
  );
}

const mascotPaths = Object.entries(sprites.palette).map(([key, fill]) => [fill, pathOf(sprites.mascot, (c) => c === key)] as const);

/** 原创吉祥物:抱相机的猫 */
export function Mascot({ width = 60 }: { width?: number }) {
  const w = sprites.mascot[0].length;
  const h = sprites.mascot.length;
  return (
    <Svg width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`}>
      {mascotPaths.map(([fill, d]) => <Path key={fill} d={d} fill={fill} />)}
    </Svg>
  );
}

const propPaths = Object.fromEntries(
  Object.entries(sprites.props).map(([name, rows]) => [name, Object.entries(sprites.palette).map(([key, fill]) => [fill, pathOf(rows, (c) => c === key)] as const)]),
);

/** 彩色像素道具(小游戏的障碍物),拉伸到给定宽高 */
export function Prop({ name, width, height }: { name: keyof typeof sprites.props; width: number; height: number }) {
  const rows = sprites.props[name];
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${rows[0].length} ${rows.length}`} preserveAspectRatio="none">
      {propPaths[name].map(([fill, d]) => (d ? <Path key={fill} d={d} fill={fill} /> : null))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: FONT, color: theme.ink, fontSize: size.body, includeFontPadding: false },
});
