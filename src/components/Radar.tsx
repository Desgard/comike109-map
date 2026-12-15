// 雷达图风格地图的绘制件:方格底、表盘外壳、发光点、红色三角、边缘指示、风格切换按钮。全部自绘,无外部素材。
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { clusterPoints, dialPoint, edgeIndicator, gridPath, gridStep } from '../lib/radar';
import { useI18n } from '../state/lang';
import { useMapStyle } from '../state/mapStyle';
import { size as fontSize, theme } from '../theme';
import { Icon, PixelBox, Txt } from './pixel';
import { useReduceMotion } from './useReduceMotion';

export const radar = {
  screen: '#1E9B2B',
  line: '#0C4F14',
  shell: '#E6E8E2',
  shellEdge: '#AEB3A8',
  dot: '#FFFBD0',
  glow: '#F4FF9A',
  faint: '#8FE08F',
  user: '#E8221B',
  gift: '#4FE0FF',
  text: '#F4FFE8',
};

/** 方格底,画在屏幕坐标里;origin 是地图原点的屏幕位置 */
export function RadarGrid({ width, height, scale, originX, originY }: { width: number; height: number; scale: number; originX: number; originY: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Path d={`M0 0H${width}V${height}H0z`} fill={radar.screen} />
      <Path d={gridPath(width, height, gridStep(scale), originX, originY)} stroke={radar.line} strokeWidth={1.5} fill="none" />
    </Svg>
  );
}

/** 表盘外壳:叠在地图上的一圈浅灰白圆角框,不参与点按 */
export function RadarShell() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shell]}>
      <View style={styles.shellEdge} />
    </View>
  );
}

/** 黄白色发光点,(left, top) 是圆心 */
export function Blip({ left, top, r = 7, ring, count, dim }: { left: number; top: number; r?: number; ring?: string; count?: number; dim?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: left - r * 2, top: top - r * 2, width: r * 4, height: r * 4, opacity: dim ? 0.35 : 1 }}>
      <Svg width={r * 4} height={r * 4} viewBox="-2 -2 4 4">
        <Circle r={1.9} fill={radar.glow} opacity={0.18} />
        <Circle r={1.45} fill={radar.glow} opacity={0.32} />
        <Circle r={1} fill={radar.dot} stroke={ring} strokeWidth={ring ? 0.38 : 0} />
      </Svg>
      {count ? <Txt style={[styles.count, { left: r * 3, top: -3 }]}>{count}</Txt> : null}
    </View>
  );
}

/** 已选目标外面的脉冲圈;系统开了「减弱动态效果」时静止 */
export function RadarPulse({ left, top, size = 46 }: { left: number; top: number; size?: number }) {
  const still = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still, t]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: left - size / 2, top: top - size / 2, width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: radar.dot,
        opacity: still ? 0.85 : t.interpolate({ inputRange: [0, 1], outputRange: [0.95, 0.15] }),
        transform: still ? [] : [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1.25] }) }],
      }}
    />
  );
}

/** 目标在视野外时,贴边的黄色箭头 */
export function RadarEdge({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const e = edgeIndicator(left, top, width, height);
  if (!e) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: e.left - 15, top: e.top - 15, width: 30, height: 30, transform: [{ rotate: `${e.angle}deg` }] }}>
      <Svg width={30} height={30} viewBox="-10 -10 20 20">
        <Path d="M0 -9L8 6L0 2L-8 6z" fill={radar.dot} stroke={radar.line} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}

const TRIANGLE = 'M0 -10L8.5 7H-8.5z';

/** 当前位置页的圆形雷达:以用户为中心,前方朝上(没有指南针时北朝上)。点都是北朝上的米制坐标。 */
export function RadarDial({ me, goal, others, heading, rangeM, label }: { me: { x: number; y: number }; goal: { x: number; y: number } | null; others: { x: number; y: number }[]; heading: number; rangeM: number; label: string }) {
  const R = 100;
  const t = goal ? dialPoint(me, goal, heading, rangeM, R) : null;
  let dots = '';
  for (const p of others) {
    const q = dialPoint(me, p, heading, rangeM, R);
    if (!q.outside) dots += `M${(q.x - 1.4).toFixed(1)} ${q.y.toFixed(1)}a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0z`;
  }
  const n = dialPoint({ x: 0, y: 0 }, { x: 0, y: -1e6 }, heading, rangeM, R, 0.93);
  return (
    <View style={styles.dial} accessible accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox="-112 -112 224 224">
        <Circle r={110} fill={radar.shell} stroke={theme.ink} strokeWidth={2.5} />
        <Circle r={R} fill={radar.screen} stroke={radar.shellEdge} strokeWidth={3} />
        <Path d={dialGrid(R, 25)} stroke={radar.line} strokeWidth={1.6} fill="none" />
        {dots ? <Path d={dots} fill={radar.faint} opacity={0.55} /> : null}
        {t ? (
          <G x={t.x} y={t.y}>
            <Circle r={15} fill={radar.glow} opacity={0.18} />
            <Circle r={11} fill={radar.glow} opacity={0.34} />
            <Circle r={7.5} fill={radar.dot} stroke={t.outside ? radar.user : undefined} strokeWidth={t.outside ? 2 : 0} />
          </G>
        ) : null}
        <G x={n.x} y={n.y}>
          <Circle r={8.5} fill={theme.ink} />
          <Path d="M-4 -5h2.4l2.9 6v-6h2.7V5h-2.4L-1.3 -1V5h-2.7z" fill={radar.text} />
        </G>
        {/* 用户:中心的红色三角,尖端指向机头方向(盘面已转成前方朝上) */}
        <Path d={TRIANGLE} fill={radar.user} stroke={theme.ink} strokeWidth={1.2} />
      </Svg>
    </View>
  );
}

function dialGrid(R: number, step: number): string {
  let d = '';
  for (let v = -R + step / 2; v < R; v += step) {
    const h = Math.sqrt(R * R - v * v);
    d += `M${v} ${-h}V${h}M${-h} ${v}H${h}`;
  }
  return d;
}

/** 「原版官方图 / 多拉贡雷达图」切换:一个小图标按钮,点开是两项的小菜单,选完或点外面收起。 */
export function MapStyleSwitch() {
  const { t } = useI18n();
  const { style, setStyle } = useMapStyle();
  const screen = useWindowDimensions();
  const button = useRef<ViewInstance | null>(null);
  /** 菜单位置(窗口坐标);null 表示收起 */
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const close = () => setAt(null);
  // 旋转、折叠屏开合后锚点就不对了,直接收起
  useEffect(close, [screen.width, screen.height]);
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAt({ top: y + h - 2, right: Math.max(8, screen.width - x - w) }));
  const name = (v: 'official' | 'radar') => (v === 'radar' ? t.mapStyleRadar : t.mapStyleOfficial);
  return (
    <>
      <Pressable
        ref={button}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={`${t.mapStyleLabel}: ${name(style)}`}
        accessibilityState={{ expanded: !!at }}
        onPress={open}
        style={styles.switchHit}
      >
        <PixelBox unit={2} color={style === 'radar' ? radar.screen : theme.card} contentStyle={styles.switchFace}>
          <Icon name="layers" size={18} color={style === 'radar' ? theme.card : theme.ink} />
        </PixelBox>
      </Pressable>
      <Modal visible={!!at} transparent animationType="none" statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']} onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t.close} onPress={close} />
        {at ? (
          <View style={[styles.menu, at]} accessibilityViewIsModal>
            <PixelBox shadow unit={2}>
              {(['official', 'radar'] as const).map((v) => (
                <Pressable
                  key={v}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: v === style }}
                  onPress={() => {
                    setStyle(v);
                    close();
                  }}
                  style={[styles.option, v === style && { backgroundColor: theme.sunken }]}
                >
                  <View style={styles.check}>{v === style ? <Icon name="check" size={16} /> : null}</View>
                  <Txt style={{ fontSize: fontSize.small }}>{name(v)}</Txt>
                </Pressable>
              ))}
            </PixelBox>
          </View>
        ) : null}
      </Modal>
    </>
  );
}

export { clusterPoints };

const styles = StyleSheet.create({
  shell: { borderWidth: 6, borderColor: radar.shell, borderRadius: 24 },
  shellEdge: { flex: 1, borderWidth: 2, borderColor: radar.shellEdge, borderRadius: 18 },
  count: { position: 'absolute', color: radar.dot, fontSize: fontSize.body },
  dial: { width: '100%', maxWidth: 340, aspectRatio: 1, alignSelf: 'center' },
  // 看得见的只有 32pt,热区 44pt;负边距让它不把所在的行撑高
  switchHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginVertical: -8, marginRight: -6 },
  switchFace: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 8, paddingRight: 14 },
  check: { width: 16, alignItems: 'center' },
});
