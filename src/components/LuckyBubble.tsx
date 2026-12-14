// 作者账号页顶部的好运气泡:吉祥物 + 像素对话框 + 小爱心和星星。
// 系统开了「减弱动态效果」时全部静止。
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useI18n } from '../state/lang';
import { theme } from '../theme';
import { Icon, Mascot, PixelBox, Txt } from './pixel';

/** 0 → 1 → 0 循环;减弱动态效果时停在 0 */
function useBob() {
  const [value] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(true);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (still) return;
    const step = (toValue: number) => Animated.timing(value, { toValue, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => {
      loop.stop();
      value.setValue(0);
    };
  }, [still, value]);
  return value;
}

/** 四角星,7×7 像素 */
function Sparkle({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 7 7">
      <Path d="M3 0h1v2h1v1h2v1h-2v1h-1v2h-1v-2h-1v-1h-2v-1h2v-1h1z" fill={color} />
    </Svg>
  );
}

export function LuckyBubble() {
  const { t } = useI18n();
  const bob = useBob();
  const hop = { transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] };
  const twinkle = { opacity: bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) };
  const deco = (style: StyleProp<ViewStyle>, child: React.ReactNode, motion: typeof hop | typeof twinkle) => (
    <Animated.View style={[styles.deco, style, motion]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {child}
    </Animated.View>
  );
  return (
    <View style={styles.row}>
      <Animated.View style={hop}>
        <Mascot width={64} />
      </Animated.View>
      <View style={styles.bubble}>
        <PixelBox shadow color={theme.pink} contentStyle={styles.content}>
          <Txt style={styles.text}>{t.luckyFollow}</Txt>
        </PixelBox>
        {/* 指向吉祥物的阶梯小尾巴 */}
        <View style={styles.tail} />
        <View style={styles.tailTip} />
        {deco({ top: -12, right: 2 }, <Icon name="heartFill" size={22} color={theme.accent} />, hop)}
        {deco({ top: -10, left: 8 }, <Sparkle size={18} color={theme.yellow} />, twinkle)}
        {deco({ bottom: -9, right: 30 }, <Sparkle size={14} color={theme.accent} />, twinkle)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  bubble: { flex: 1 },
  content: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  text: { textAlign: 'center', lineHeight: 24 },
  tail: { position: 'absolute', left: -6, top: '50%', marginTop: -9, width: 6, height: 15, backgroundColor: theme.ink },
  tailTip: { position: 'absolute', left: -10, top: '50%', marginTop: -5, width: 4, height: 7, backgroundColor: theme.ink },
  deco: { position: 'absolute' },
});
