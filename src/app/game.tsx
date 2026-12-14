// 小猫跳跃小游戏(资料页连点小猫进入)。整局只有一个时间值,原生驱动它推出所有画面;
// JS 每帧只做碰撞和计分。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mascot, PixelBox, Prop, Txt } from '../components/pixel';
import { Sides } from '../components/Sides';
import { Button, IconButton } from '../components/ui';
import { useReduceMotion } from '../components/useReduceMotion';
import { AIR, CAT_W, CAT_X, crashTime, distanceAt, distanceCurve, JUMP, KINDS, makeCourse, MAX_TIME, type Obstacle, scoreAt } from '../lib/catRun';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';

const BEST_KEY = 'catRunBest.v1';
const STAGE_H = 240;
const GROUND = 40;
type Phase = 'ready' | 'running' | 'paused' | 'over';

const curve = distanceCurve();
const arc = Array.from({ length: 21 }, (_, i) => i / 20);

export default function GameScreen() {
  return <Sides edges={['left', 'right', 'bottom']}><GameContent /></Sides>;
}

function GameContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const still = useReduceMotion();
  const [phase, setPhase] = useState<Phase>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState<Obstacle[]>([]);

  const [time] = useState(() => new Animated.Value(0));
  const [jump] = useState(() => new Animated.Value(0));
  const [world] = useState(() => {
    const distance = time.interpolate({ inputRange: curve.input, outputRange: curve.output });
    const step = Animated.modulo(distance, 40);
    const feet = step.interpolate({ inputRange: [0, 19, 20, 40], outputRange: [1, 1, 0, 0] });
    return {
      track: Animated.multiply(distance, -1),
      ground: Animated.multiply(step, -1),
      sky: Animated.multiply(Animated.modulo(Animated.multiply(distance, 0.15), 240), -1),
      feet,
      otherFeet: Animated.subtract(1, feet),
      cat: jump.interpolate({ inputRange: arc, outputRange: arc.map((p) => -JUMP * 4 * p * (1 - p)) }),
    };
  });
  const run = useRef({ phase: 'ready' as Phase, start: 0, at: 0, jumpedAt: -AIR, course: [] as Obstacle[], frame: 0, key: '', shown: 0 });
  const bestRef = useRef(0);

  const now = () => (performance.now() - run.current.start) / 1000;
  const go = (next: Phase) => {
    run.current.phase = next;
    setPhase(next);
  };

  function freeze(at: number) {
    cancelAnimationFrame(run.current.frame);
    time.stopAnimation();
    jump.stopAnimation();
    // 停在判定的那一刻,画面和结果对得上
    time.setValue(at);
    const p = (at - run.current.jumpedAt) / AIR;
    jump.setValue(p > 0 && p < 1 ? p : 0);
    run.current.at = at;
    setScore(scoreAt(at));
  }

  function end(at: number) {
    freeze(at);
    go('over');
    const final = scoreAt(at);
    if (final > bestRef.current) {
      bestRef.current = final;
      setBest(final);
      AsyncStorage.setItem(BEST_KEY, String(final)).catch(() => {});
    }
  }

  function loop() {
    const r = run.current;
    const at = Math.min(now(), MAX_TIME);
    const hit = crashTime(r.at, at, r.jumpedAt, r.course);
    if (hit !== undefined || at >= MAX_TIME) return end(hit ?? at);
    r.at = at;
    // 分数每 0.1 秒刷一次,少重渲染
    if (at - r.shown >= 0.1) {
      r.shown = at;
      setScore(scoreAt(at));
    }
    show(distanceAt(at));
    r.frame = requestAnimationFrame(loop);
  }

  /** 只挂载屏幕附近的障碍 */
  function show(distance: number) {
    const near = run.current.course.filter((o) => o.x > distance - 80 && o.x < distance + 1100);
    const key = `${near[0]?.x}/${near.length}`;
    if (key === run.current.key) return;
    run.current.key = key;
    setVisible(near);
  }

  function flyFrom(p: number) {
    jump.setValue(p);
    Animated.timing(jump, { toValue: 1, duration: AIR * 1000 * (1 - p), easing: Easing.linear, useNativeDriver: true }).start();
  }

  /** 从 run.current.at 开始(或继续)跑 */
  function play() {
    const r = run.current;
    r.start = performance.now() - r.at * 1000;
    time.setValue(r.at);
    Animated.timing(time, { toValue: MAX_TIME, duration: (MAX_TIME - r.at) * 1000, easing: Easing.linear, useNativeDriver: true }).start();
    const p = (r.at - r.jumpedAt) / AIR;
    if (p > 0 && p < 1) flyFrom(p);
    go('running');
    r.frame = requestAnimationFrame(loop);
  }

  function restart() {
    Object.assign(run.current, { at: 0, jumpedAt: -AIR, course: makeCourse(), key: '', shown: 0 });
    jump.setValue(0);
    setScore(0);
    show(0);
    play();
  }

  function press() {
    const r = run.current;
    if (r.phase === 'ready') restart();
    else if (r.phase === 'paused') play();
    else if (r.phase === 'running' && now() - r.jumpedAt >= AIR) {
      r.jumpedAt = now();
      flyFrom(0);
    }
  }

  useEffect(() => {
    AsyncStorage.getItem(BEST_KEY).then((v) => {
      bestRef.current = Math.max(bestRef.current, Number(v) || 0);
      setBest(bestRef.current);
    }, () => {});
    // 切到后台就暂停
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' || run.current.phase !== 'running') return;
      freeze(Math.min(now(), MAX_TIME));
      go('paused');
    });
    return () => {
      sub.remove();
      cancelAnimationFrame(run.current.frame);
      time.stopAnimation();
      jump.stopAnimation();
    };
  }, []);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/info'));
  const clouds = Math.ceil(width / 240) + 2;
  const ticks = Math.ceil(width / 40) + 2;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="back" label={t.back} onPress={back} />
        <Txt style={styles.barTitle}>{t.gameTitle}</Txt>
      </View>

      <View style={styles.body}>
        <View style={styles.scores}>
          <Txt style={styles.score}>{t.gameScore(score)}</Txt>
          <Txt style={{ color: theme.sub }}>{t.gameBest(best)}</Txt>
        </View>

        <PixelBox shadow contentStyle={styles.stage}>
          <View style={styles.clip} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            <Animated.View style={[styles.layer, { transform: [{ translateX: still ? 0 : world.sky }] }]}>
              {Array.from({ length: clouds }, (_, i) => (
                <View key={i} style={{ position: 'absolute', left: i * 240 + 40, top: 0 }}>
                  <Cloud top={24} left={0} width={46} />
                  <Cloud top={64} left={130} width={30} />
                  <Hall left={60} />
                </View>
              ))}
            </Animated.View>

            <View style={styles.ground} />
            <Animated.View style={[styles.layer, { transform: [{ translateX: world.ground }] }]}>
              {Array.from({ length: ticks }, (_, i) => <View key={i} style={[styles.tick, { left: i * 40 }]} />)}
            </Animated.View>

            <Animated.View style={[styles.layer, { transform: [{ translateX: world.track }] }]}>
              {visible.map((o) => (
                <View key={o.x} style={{ position: 'absolute', left: o.x, bottom: GROUND }}>
                  <Prop name={o.kind} width={KINDS[o.kind].w} height={KINDS[o.kind].h} />
                </View>
              ))}
            </Animated.View>

            <Animated.View style={[styles.cat, { transform: [{ translateY: world.cat }] }]}>
              <Mascot width={CAT_W} />
              <Animated.View style={[styles.feet, { opacity: world.feet }]}>
                <View style={[styles.foot, { left: 10 }]} />
                <View style={[styles.foot, { left: 34, bottom: 3 }]} />
              </Animated.View>
              <Animated.View style={[styles.feet, { opacity: world.otherFeet }]}>
                <View style={[styles.foot, { left: 15, bottom: 3 }]} />
                <View style={[styles.foot, { left: 29 }]} />
              </Animated.View>
            </Animated.View>
          </View>
        </PixelBox>

        <Txt style={styles.hint}>{phase === 'ready' ? t.gameStart : phase === 'paused' ? t.gamePaused : phase === 'over' ? t.gameOver : ' '}</Txt>
      </View>

      {/* 除顶栏外整屏都能点;结束后撤掉,免得手快直接重开 */}
      {phase === 'over' ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={t.gameJump} onPressIn={press} style={[styles.touch, { top: insets.top + 54 }]} />
      )}
      {phase === 'over' ? (
        <View style={styles.actions}>
          <Button label={t.gameAgain} color={theme.pink} onPress={restart} />
          <Button label={t.gameExit} onPress={back} />
        </View>
      ) : null}
    </View>
  );
}

function Cloud({ top, left, width }: { top: number; left: number; width: number }) {
  return (
    <View style={{ position: 'absolute', top, left }}>
      <View style={{ marginLeft: width / 4, width: width / 2, height: 6, backgroundColor: theme.sunken }} />
      <View style={{ width, height: 8, backgroundColor: theme.sunken }} />
    </View>
  );
}

/** 远处的展馆和小旗 */
function Hall({ left }: { left: number }) {
  return (
    <View style={{ position: 'absolute', left, top: STAGE_H - GROUND - 46, width: 120, height: 46 }}>
      <View style={{ position: 'absolute', left: 14, bottom: 0, width: 92, height: 26, backgroundColor: theme.grid }} />
      <View style={{ position: 'absolute', left: 30, bottom: 26, width: 60, height: 10, backgroundColor: theme.grid }} />
      <View style={{ position: 'absolute', left: 106, bottom: 0, width: 3, height: 46, backgroundColor: theme.grid }} />
      <View style={{ position: 'absolute', left: 109, top: 0, width: 12, height: 9, backgroundColor: theme.grid }} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  barTitle: { flex: 1, color: theme.sub },
  body: { padding: 14, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  scores: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  score: { fontSize: size.title },
  stage: { height: STAGE_H },
  clip: { flex: 1, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  ground: { position: 'absolute', left: 0, right: 0, bottom: GROUND - 3, height: 3, backgroundColor: theme.ink },
  tick: { position: 'absolute', bottom: GROUND - 16, width: 12, height: 3, backgroundColor: theme.sub },
  cat: { position: 'absolute', left: CAT_X, bottom: GROUND },
  feet: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 8 },
  foot: { position: 'absolute', bottom: 0, width: 9, height: 4, backgroundColor: theme.ink },
  hint: { textAlign: 'center', color: theme.sub, lineHeight: 24 },
  touch: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  actions: { paddingHorizontal: 40, gap: 10, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
