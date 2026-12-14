// 资料页小猫彩蛋:点一下跳一下并冒出爱心,连点 5 次进跳跃小游戏。
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { tapStreak, TAPS_TO_PLAY } from '../lib/catRun';
import { useI18n } from '../state/lang';
import { theme } from '../theme';
import { Icon, Mascot, PixelBox, Txt } from './pixel';
import { useReduceMotion } from './useReduceMotion';

export function CatEgg() {
  const router = useRouter();
  const { t } = useI18n();
  const still = useReduceMotion();
  const [jump] = useState(() => new Animated.Value(0));
  const [hearts, setHearts] = useState<number[]>([]);
  const streak = useRef({ count: 0, at: 0 });
  const nextId = useRef(0);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hiding = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [bubble, setBubble] = useState(false);
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(
    () => () => {
      clearTimeout(opening.current);
      clearTimeout(hiding.current);
    },
    [],
  );

  /** 气泡弹出来,停手 2.5 秒后收起 */
  function showBubble() {
    if (!bubble) {
      setBubble(true);
      AccessibilityInfo.announceForAccessibility(t.catLuck);
      pop.setValue(still ? 1 : 0);
      if (!still) Animated.spring(pop, { toValue: 1, speed: 24, bounciness: 10, useNativeDriver: true }).start();
    }
    clearTimeout(hiding.current);
    hiding.current = setTimeout(() => setBubble(false), 2500);
  }

  function tap() {
    if (!still) {
      jump.setValue(0);
      Animated.sequence([
        Animated.timing(jump, { toValue: -16, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(jump, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]).start();
    }
    showBubble();
    const id = nextId.current++;
    setHearts((all) => [...all.slice(-9), id]);
    streak.current = tapStreak(streak.current, Date.now());
    if (streak.current.count < TAPS_TO_PLAY) return;
    streak.current = { count: 0, at: 0 };
    // 让第 5 下的爱心先飞起来
    clearTimeout(opening.current);
    opening.current = setTimeout(() => router.push('/game'), 350);
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t.catTap} onPress={tap} style={styles.cat}>
      <Animated.View style={{ transform: [{ translateY: jump }] }}>
        <Mascot width={72} />
      </Animated.View>
      {bubble ? (
        <Animated.View pointerEvents="none" style={[styles.bubble, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
          <PixelBox shadow color={theme.pink} contentStyle={styles.bubbleContent}>
            <Txt style={styles.bubbleText}>{t.catLuck}</Txt>
          </PixelBox>
          {/* 指向小猫的阶梯小尾巴 */}
          <View style={styles.tail} />
          <View style={styles.tailTip} />
        </Animated.View>
      ) : null}
      {hearts.map((id) => (
        <Heart key={id} id={id} still={still} onDone={() => setHearts((all) => all.filter((x) => x !== id))} />
      ))}
    </Pressable>
  );
}

function Heart({ id, still, onDone }: { id: number; still: boolean; onDone: () => void }) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(value, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onDone);
    return () => value.stopAnimation();
  }, []);
  // 相邻的爱心左右错开
  const drift = [0, -22, 18, -10, 26][id % 5];
  const opacity = value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] });
  const transform = still
    ? [{ translateX: drift }]
    : [
        { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
        { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -54] }) },
      ];
  return (
    <Animated.View pointerEvents="none" style={[styles.heart, { opacity, transform }]}>
      <Icon name="heartFill" size={20} color={theme.accent} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // 盖在右边的展会文字上面
  cat: { zIndex: 1 },
  heart: { position: 'absolute', top: -8, left: 26 },
  bubble: { position: 'absolute', left: 84, top: 6, width: 208 },
  bubbleContent: { paddingHorizontal: 10, paddingVertical: 8 },
  bubbleText: { textAlign: 'center', lineHeight: 22 },
  tail: { position: 'absolute', left: -6, top: 14, width: 6, height: 15, backgroundColor: theme.ink },
  tailTip: { position: 'absolute', left: -10, top: 18, width: 4, height: 7, backgroundColor: theme.ink },
});
