// DAY2(12/30)同人摊位地图:西 1・2 / 南 1・2 / 东 1・2・3 / 东 7 的官方 PDF 底图。
// 页面是「地图铺满 + 底部可拖动抽屉(名单)」:抽屉三档(收起 / 半开 / 全开),拖把手或头部切换,松手吸附。
// 点名单里的人,地图平移放大并高亮那个摊位(抽屉自动让位);点地图标记,抽屉升起并滚到对应的人。
// 底图是联网加载后缓存的外站图片,没有放进安装包。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, type LayoutChangeEvent, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { GestureDetector, ScrollView as GestureScrollView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { CIRCLE_HALLS, type CircleGroup, type CircleHall, circleFocusZoom, circleGroups, circleMarkLabel } from '../lib/circle';
import { type Detent, detentForBack, detentForMapTap, detentForPick, drawerHeights, dragHeight, nextByTap, parseDetent, snapDetent } from '../lib/drawer';
import { useLayout } from '../lib/layout';
import { type Box, type Camera, centerCamera, clampCamera, easeOut, fitScale, focusCamera, lerpCamera, mapToScreen, type Size, zoomAt } from '../lib/mapGeometry';
import { displayPerson, profileKeyFor } from '../lib/profiles';
import { site } from '../lib/site';
import { useData } from '../state/data';
import { useI18n } from '../state/lang';
import { useMapStyle } from '../state/mapStyle';
import { clusterPoints } from '../lib/radar';
import { Blip, radar as radarColors, RadarEdge, RadarGrid, RadarShell } from './Radar';
import { size, theme } from '../theme';
import { useOpenProfile } from './CoserName';
import { Icon, PixelBox, PixelInput, Txt } from './pixel';
import { Chips, IconButton, LinkButton, openUrl } from './ui';
import { useReduceMotion } from './useReduceMotion';

const OFFICIAL_PDF = 'https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf#page=5';
/** 放大到这个倍率(屏幕点 / 地图单位)才尝试写摊号 */
const LABEL_AT = 2.2;
const DETENT_KEY = 'circle-drawer-detent';
const ANIM_MS = 320;
const WIDE_DRAWER = 420;

/**
 * 给地图的镜头指令;n 递增表示一条新指令。bottom 是这条指令生效后抽屉盖住的高度。
 * focus 定位放大到某组摊位;reveal 只在它被抽屉盖住时平移到可见处;reset 回全图。
 */
interface MapCmd { kind: 'focus' | 'reveal' | 'reset'; key: string; n: number; bottom: number }

export function CircleMap() {
  const { wide } = useLayout();
  const { data, places } = useData();
  const { t, label } = useI18n();
  const openProfile = useOpenProfile();
  const still = useReduceMotion();
  const [hall, setHall] = useState<CircleHall>('west12');
  const [query, setQuery] = useState('');
  const [pin, setPin] = useState('');
  const [area, setArea] = useState<Size>({ width: 0, height: 0 });
  const [detent, setDetent] = useState<Detent>(1);
  const [loaded, setLoaded] = useState(false);
  const [cmd, setCmd] = useState<MapCmd>({ kind: 'reset', key: '', n: 0, bottom: 0 });
  const scroller = useRef<ScrollViewInstance | null>(null);
  const rowY = useRef(new Map<string, number>());
  const groups = useMemo(() => circleGroups(data.events, hall, query), [data.events, hall, query]);
  const shown = groups.flatMap((g) => g.rows.map((e) => [e, g] as const));
  shown.sort((a, b) => a[0].booth.localeCompare(b[0].booth, 'ja', { numeric: true }));
  const total = data.events.some((e) => e.hall === 'circle');
  const pinned = groups.find((g) => g.key === pin);

  const heights = useMemo(() => drawerHeights(area.height), [area.height]);
  const lift = useRef(new Animated.Value(0)).current;
  const liftNow = useRef(0);
  const live = useRef({ heights, detent, pin, still });
  live.current = { heights, detent, pin, still };
  useEffect(() => {
    const id = lift.addListener(({ value }) => { liftNow.current = value; });
    return () => lift.removeListener(id);
  }, [lift]);
  useEffect(() => {
    AsyncStorage.getItem(DETENT_KEY).then((v) => setDetent(parseDetent(v)), () => {}).finally(() => setLoaded(true));
    // 先把三张底图都排进缓存,切馆时不用再等
    Image.prefetch([...CIRCLE_HALLS].sort((a) => (a === 'west12' ? -1 : 1)).map((h) => site.circleMaps[h][0]), 'disk').catch(() => {});
  }, []);

  /** 抽屉落到某一档;自己拖动时由 velocity(点/秒,向上为正)带一点惯性 */
  const settle = useCallback((d: Detent, velocity = 0, instant = false) => {
    const { heights: hs, still: reduce, pin: pinNow } = live.current;
    setDetent(d);
    AsyncStorage.setItem(DETENT_KEY, String(d)).catch(() => {});
    lift.stopAnimation();
    if (instant || reduce) lift.setValue(hs[d]);
    else Animated.spring(lift, { toValue: hs[d], velocity: velocity / 1000, stiffness: 240, damping: 26, mass: 1, useNativeDriver: false }).start();
    // 抽屉升起后,高亮的摊位若被盖住,把它平移到可见处
    if (pinNow) setCmd((c) => ({ kind: 'reveal', key: pinNow, n: c.n + 1, bottom: hs[d] }));
    AccessibilityInfo.announceForAccessibility?.(t.circleDrawerDetent[d]);
  }, [lift, t]);
  // 容器尺寸变化(首次、旋转、Duo 折叠)时,抽屉重新落到当前档位
  useEffect(() => {
    if (area.height && loaded) lift.setValue(heights[detent]);
  }, [heights, loaded]);
  const startH = useRef(0);
  const dragBegin = () => {
    lift.stopAnimation();
    startH.current = liftNow.current;
  };
  const dragMove = (translationY: number) => lift.setValue(dragHeight(startH.current - translationY, live.current.heights));
  const dragEnd = (velocityY: number) => settle(snapDetent(liftNow.current, -velocityY, live.current.heights, live.current.detent), -velocityY);
  const drag = usePanGesture({
    runOnJS: true,
    minDistance: 4,
    onBegin: () => dragBegin(),
    onUpdate: (e) => dragMove(e.translationY),
    onDeactivate: (e) => dragEnd(e.velocityY),
  });
  // 名单滚到顶之后继续往下拉,才带着抽屉一起降;没到顶时这条手势关着,名单自己滚,不会抢手势
  // (回到顶只在这一次手指抬起后才算,同一次拖动里不会从滚动变成拉抽屉)
  const [atTop, setAtTop] = useState(true);
  const pull = usePanGesture({
    runOnJS: true,
    enabled: atTop,
    activeOffsetY: 12,
    failOffsetY: -8,
    onBegin: () => dragBegin(),
    onUpdate: (e) => dragMove(e.translationY),
    onDeactivate: (e) => dragEnd(e.velocityY),
  });

  // Android 返回键:抽屉全开时先收到半开
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        const next = detentForBack(live.current.detent);
        if (next === null) return false;
        settle(next);
        return true;
      });
      return () => sub.remove();
    }, [settle]),
  );

  const reset = useCallback(() => {
    setPin('');
    const { heights: hs, detent: d } = live.current;
    setCmd((c) => ({ kind: 'reset', key: '', n: c.n + 1, bottom: Math.min(hs[d], hs[1]) }));
  }, []);
  // 点名单:抽屉让位(全开降半开),地图平移放大到可见区域中央;再点同一个就复位
  const pickFromList = (g: CircleGroup) => {
    if (g.key === pin) return reset();
    const d = detentForPick(detent);
    setPin(g.key);
    setCmd((c) => ({ kind: 'focus', key: g.key, n: c.n + 1, bottom: heights[d] }));
    if (d !== detent) {
      setDetent(d);
      AsyncStorage.setItem(DETENT_KEY, String(d)).catch(() => {});
      lift.stopAnimation();
      if (still) lift.setValue(heights[d]);
      else Animated.spring(lift, { toValue: heights[d], stiffness: 240, damping: 26, mass: 1, useNativeDriver: false }).start();
    }
  };
  // 点地图标记:抽屉升到半开,名单滚到对应的人
  const pickFromMap = (key: string) => {
    setPin(key);
    if (!key) return;
    const d = detentForMapTap(detent);
    if (d !== detent) settle(d);
    setCmd((c) => ({ kind: 'reveal', key, n: c.n + 1, bottom: heights[d] }));
    const y = rowY.current.get(key);
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - 6), animated: !still });
  };
  const mapNote = pinned ? (pinned.spot.exact ? t.circleFocused(pinned.rows.length) : t.circleBlockOnly) : t.circleTapHint;
  const full = detent === 2;

  return (
    <View style={{ flex: 1 }}>
      <Chips
        value={hall}
        options={CIRCLE_HALLS.map((h): [CircleHall, string] => [h, label(site.circleNames[h])])}
        onChange={(h) => {
          setHall(h);
          rowY.current.clear();
          reset();
        }}
      />
      <View style={styles.searchRow}>
        <PixelBox style={{ flex: 1 }} contentStyle={styles.search}>
          <Icon name="search" size={18} color={theme.sub} />
          <PixelInput
            value={query}
            onChangeText={(q) => {
              setQuery(q);
              reset();
            }}
            placeholder={t.circleSearch}
            accessibilityLabel={t.circleSearch}
            returnKeyType="search"
            autoCorrect={false}
            style={{ flex: 1, padding: 0 }}
          />
          {query ? (
            <Pressable hitSlop={12} accessibilityLabel={t.circleClear} onPress={() => setQuery('')}>
              <Icon name="close" size={22} color={theme.sub} />
            </Pressable>
          ) : null}
        </PixelBox>
      </View>
      <View
        style={styles.stage}
        onLayout={(e: LayoutChangeEvent) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      >
        {area.height && loaded ? (
          <HallMap key={hall} hall={hall} groups={groups} pin={pin} cmd={cmd} still={still} bottom={heights[detent]} lift={lift} onPin={pickFromMap} onReset={reset} />
        ) : null}
        <View pointerEvents="box-none" style={styles.noteBar}>
          <View style={styles.note}>
            <Txt style={[styles.barText, pinned && !pinned.spot.exact && { color: theme.accent }]} numberOfLines={1}>{mapNote}</Txt>
            {pin ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t.circleResetZoom} onPress={reset} hitSlop={6}>
                <PixelBox unit={2} contentStyle={styles.barButton}>
                  <Txt style={{ fontSize: size.small }}>{t.circleResetZoom}</Txt>
                </PixelBox>
              </Pressable>
            ) : null}
          </View>
        </View>
        {area.height && loaded ? (
          <Animated.View style={[styles.drawer, wide ? { width: WIDE_DRAWER, left: 12 } : { left: 0, right: 0 }, { height: lift }]}>
            <GestureDetector gesture={drag}>
              <View collapsable={false} style={styles.head}>
                <Pressable
                  accessibilityRole="adjustable"
                  accessibilityLabel={t.circleDrawerHandle}
                  accessibilityValue={{ text: t.circleDrawerDetent[detent] }}
                  accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                  onAccessibilityAction={(e) => settle(Math.max(0, Math.min(2, detent + (e.nativeEvent.actionName === 'increment' ? 1 : -1))) as Detent)}
                  onPress={() => settle(nextByTap(detent))}
                  style={styles.grip}
                >
                  <View style={styles.gripRow}>
                    {[0, 1, 2, 3, 4].map((i) => <View key={i} style={[styles.gripDot, { backgroundColor: i % 2 ? theme.sub : theme.ink }]} />)}
                  </View>
                  <View style={styles.titleRow}>
                    <Txt style={{ flex: 1, fontSize: size.large }} numberOfLines={1}>{shown.length || !total ? t.circleListTitle(shown.length) : t.circleNone}</Txt>
                    <Icon name={full ? 'down' : 'up'} size={20} />
                  </View>
                </Pressable>
              </View>
            </GestureDetector>
            <GestureDetector gesture={pull}>
            <GestureScrollView
              simultaneousWith={pull}
              ref={scroller}
              style={{ flex: 1 }}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={32}
              onScroll={(e) => { if (e.nativeEvent.contentOffset.y > 0) setAtTop(false); }}
              onScrollEndDrag={(e) => setAtTop(e.nativeEvent.contentOffset.y <= 0)}
              onMomentumScrollEnd={(e) => setAtTop(e.nativeEvent.contentOffset.y <= 0)}
            >
              <Txt style={styles.sub}>{t.circleNote}</Txt>
              <Txt style={styles.sub}>{shown.length ? t.circleShown(shown.length) : total ? t.circleNone : t.circleLoading}</Txt>
              {shown.map(([e, g]) => {
                const key = profileKeyFor(places, e);
                const on = g.key === pin;
                return (
                  <View key={e.id} onLayout={(ev) => { if (!rowY.current.has(g.key) || on) rowY.current.set(g.key, ev.nativeEvent.layout.y); }}>
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => pickFromList(g)}>
                      <PixelBox shadow color={on ? '#FFE9A8' : theme.card} contentStyle={styles.card}>
                        <Pressable disabled={!key} accessibilityRole={key ? 'link' : undefined} onPress={() => key && openProfile(key)}>
                          <Txt style={{ fontSize: size.large, color: key ? theme.accent : theme.ink }}>{displayPerson(e.coser)}{key ? ' ›' : ''}</Txt>
                        </Pressable>
                        <Txt>{e.booth}{e.brand ? ` · ${e.brand}` : ''}</Txt>
                        <Txt style={styles.sub}>{g.spot.exact ? t.circleExact : t.circleAreaOnly}{/寄售|帮手|委託|委托|关联/.test(e.character) ? ` · ${e.character}` : ''}</Txt>
                        {e.source ? <View style={styles.links}><LinkButton label={t.circleSource} url={e.source} /></View> : null}
                      </PixelBox>
                    </Pressable>
                  </View>
                );
              })}
              <Pressable accessibilityRole="link" onPress={() => openUrl(OFFICIAL_PDF)}>
                <Txt style={[styles.sub, { color: theme.accent }]}>{t.circleOfficialPdf} ›</Txt>
              </Pressable>
            </GestureScrollView>
            </GestureDetector>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

function HallMap({ hall, groups, pin, cmd, still, bottom, lift, onPin, onReset }: { hall: CircleHall; groups: CircleGroup[]; pin: string; cmd: MapCmd; still: boolean; bottom: number; lift: Animated.Value; onPin: (key: string) => void; onReset: () => void }) {
  const { t, label } = useI18n();
  const { radar } = useMapStyle();
  const [url, left, top, right, mapBottom] = site.circleMaps[hall];
  const box: Box = useMemo(() => ({ x: left, y: top, w: right - left, h: mapBottom - top }), [left, top, right, mapBottom]);
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: 0 });
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const bottomRef = useRef(bottom);
  bottomRef.current = bottom;
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const frame = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);
  const handled = useRef(-1);
  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  useEffect(() => stop, []);
  const move = (next: (c: Camera) => Camera) => {
    if (!view) return;
    stop();
    setCamera((c) => clampCamera(next(c), box, view, bottomRef.current));
  };
  /** 平滑移到目标镜头;系统开了减弱动态效果就直接跳过去 */
  const glide = (to: Camera, instant: boolean) => {
    stop();
    const from = cameraRef.current;
    if (instant || still || !from.scale) return setCamera(to);
    const start = Date.now();
    const step = () => {
      const k = (Date.now() - start) / ANIM_MS;
      setCamera(lerpCamera(from, to, easeOut(k)));
      frame.current = k < 1 ? requestAnimationFrame(step) : null;
    };
    frame.current = requestAnimationFrame(step);
  };
  useEffect(() => {
    if (view) setCamera((c) => clampCamera(c.scale ? c : { ...c, scale: fitScale(box, view) }, box, view, bottomRef.current));
  }, [view, box]);
  // 响应名单发来的定位 / 复位 / 平移指令;点位一律放到「没被抽屉盖住的区域」中央
  useEffect(() => {
    if (!view || cmd.n === handled.current) return;
    const first = handled.current === -1;
    handled.current = cmd.n;
    const g = cmd.kind === 'reset' ? undefined : groups.find((x) => x.key === cmd.key);
    if (cmd.kind === 'reveal') {
      if (!g) return;
      const from = cameraRef.current;
      const p = mapToScreen(from, view, g.spot.at[0], g.spot.at[1]);
      if (p.left > 24 && p.left < view.width - 24 && p.top > 24 && p.top < view.height - cmd.bottom - 24) return;
      return glide(centerCamera(box, view, g.spot.at, from.scale, cmd.bottom), false);
    }
    const base = centerCamera(box, view, [box.x + box.w / 2, box.y + box.h / 2], fitScale(box, { width: view.width, height: Math.max(1, view.height - cmd.bottom) }), cmd.bottom);
    glide(g ? focusCamera(box, view, g.spot.at, circleFocusZoom(g.spot), cmd.bottom) : base, first);
  }, [cmd, view, groups, box]);

  const toScreen = (px: number, py: number) => (view ? mapToScreen(camera, view, px, py) : { left: 0, top: 0 });
  // 雷达图里挨得太近的摊位并成一个点;高亮的那个单独画
  const clusters = radar ? clusterPoints(groups.filter((g) => g.key !== pin).map((g) => ({ ...toScreen(g.spot.at[0], g.spot.at[1]), item: g })), 26) : [];

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 6,
    averageTouches: true,
    onUpdate: (e) => move((c) => ({ ...c, cx: c.cx - e.changeX / c.scale, cy: c.cy - e.changeY / c.scale })),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => view && move((c) => zoomAt(c, view, e.scaleChange, e.focalX, e.focalY)),
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 10,
    onDeactivate: (e) => {
      if (!view || e.canceled) return;
      if (radar) {
        const hit = clusters.find((c) => c.items.length > 1 && Math.hypot(c.left - e.x, c.top - e.y) < 22);
        if (hit) {
          // 合并点:还能放大就先放大把它们分开
          const next = clampCamera(zoomAt(camera, view, 2, hit.left, hit.top), box, view, bottomRef.current);
          if (next.scale > camera.scale * 1.05) return move(() => next);
        }
      }
      let best: CircleGroup | undefined;
      let distance = 26;
      for (const g of groups) {
        const p = toScreen(g.spot.at[0], g.spot.at[1]);
        const d = Math.hypot(p.left - e.x, p.top - e.y);
        if (d < distance) {
          best = g;
          distance = d;
        }
      }
      onPin(best && best.key !== pin ? best.key : '');
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  const onLayout = (e: LayoutChangeEvent) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const zoom = (factor: number) => () => view && move((c) => zoomAt(c, view, factor, view.width / 2, view.height / 2));
  const ready = !!view && camera.scale > 0;

  // 高亮圈的呼吸动画;减弱动态效果时静止
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!pin || still) return pulse.setValue(0);
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pin, still, pulse]);

  // 放大后在方块旁写摊号,放不下的不显示
  const labels: { key: string; text: string; left: number; top: number; width: number }[] = [];
  if (ready && camera.scale >= LABEL_AT) {
    const taken: { left: number; top: number; width: number }[] = [];
    for (const g of [...groups].sort((a, z) => Number(z.key === pin) - Number(a.key === pin))) {
      if (pin && g.key !== pin && taken.length > 40) continue;
      const p = toScreen(g.spot.at[0], g.spot.at[1]);
      const text = circleMarkLabel(g);
      const width = Math.ceil([...text].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? size.small : size.small * 0.62), 0)) + 8;
      const l = p.left + 9;
      const tp = p.top - 10;
      if (l < 0 || l + width > view!.width || tp < 0 || tp > view!.height - bottom - 22) continue;
      if (taken.some((q) => l < q.left + q.width + 2 && l + width + 2 > q.left && Math.abs(tp - q.top) < 21)) continue;
      taken.push({ left: l, top: tp, width });
      labels.push({ key: g.key, text, left: l, top: tp, width });
    }
  }
  const active = groups.find((g) => g.key === pin);
  const ap = ready && active ? toScreen(active.spot.at[0], active.spot.at[1]) : null;
  // 只知道区块时,圈大一点表示「大概在这一带」
  const ring = active ? (active.spot.exact ? 34 : Math.max(56, 28 * camera.scale)) : 0;

  return (
    <View style={styles.frame}>
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas} onLayout={onLayout} collapsable={false} accessibilityLabel={t.circleMapAlt(label(site.circleNames[hall]))}>
          {ready && radar ? <RadarGrid width={view!.width} height={view!.height} scale={camera.scale} originX={toScreen(left, top).left} originY={toScreen(left, top).top} /> : null}
          {ready && radar ? <View pointerEvents="none" style={{ position: 'absolute', ...toScreen(left, top), width: box.w * camera.scale, height: box.h * camera.scale, borderWidth: 1.5, borderColor: radarColors.faint }} /> : null}
          {ready && !radar && !shown && !failed ? <Txt style={styles.offline}>{t.circleLoading}</Txt> : null}
          {ready && !radar && failed ? (
            <View style={styles.offlineBox}>
              <Txt style={styles.offline}>{t.circleOffline}</Txt>
              <Pressable accessibilityRole="button" onPress={() => { setFailed(false); setShown(false); setAttempt((n) => n + 1); }}>
                <PixelBox unit={2} contentStyle={styles.barButton}><Txt style={{ fontSize: size.small }}>{t.circleRetry}</Txt></PixelBox>
              </Pressable>
            </View>
          ) : null}
          {ready && !radar && !failed ? (
            <Image
              key={attempt}
              source={url}
              cachePolicy="disk"
              contentFit="fill"
              priority="high"
              onLoad={() => setShown(true)}
              onError={() => setFailed(true)}
              style={{ position: 'absolute', ...toScreen(left, top), width: box.w * camera.scale, height: box.h * camera.scale }}
            />
          ) : null}
          {ready && radar
            ? clusters.map((c) => <Blip key={c.items[0].key} left={c.left} top={c.top} r={c.items.length > 1 ? 9 : 7} count={c.items.reduce((n, g) => n + g.rows.length, 0)} dim={!!pin} />)
            : null}
          {ready
            ? groups.map((g) => {
                const p = toScreen(g.spot.at[0], g.spot.at[1]);
                const on = g.key === pin;
                if (radar) return on ? <Blip key={g.key} left={p.left} top={p.top} r={10} ring={radarColors.user} count={g.rows.length} /> : null;
                return (
                  <View
                    key={g.key}
                    pointerEvents="none"
                    style={[
                      styles.pin,
                      { left: p.left - 6, top: p.top - 6, backgroundColor: on ? theme.yellow : g.spot.exact ? theme.accent : theme.other, opacity: pin && !on ? 0.3 : 1 },
                      on && { left: p.left - 9, top: p.top - 9, width: 18, height: 18, zIndex: 2 },
                    ]}
                  />
                );
              })
            : null}
          {ap && active ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ring,
                {
                  left: ap.left - ring / 2,
                  top: ap.top - ring / 2,
                  width: ring,
                  height: ring,
                  borderStyle: active.spot.exact ? 'solid' : 'dashed',
                  opacity: still ? 0.9 : pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }),
                  transform: still ? [] : [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] }) }],
                },
              ]}
            />
          ) : null}
          {radar && ap && view ? <RadarEdge left={ap.left} top={ap.top} width={view.width} height={view.height - bottom} /> : null}
          {radar ? <RadarShell /> : null}
          {labels.map((l) => (
            <View key={l.key} pointerEvents="none" style={[styles.label, { left: l.left, top: l.top, width: l.width }, l.key === pin && { backgroundColor: theme.yellow }]}>
              <Txt style={styles.labelText} numberOfLines={1}>{l.text}</Txt>
            </View>
          ))}
        </View>
      </GestureDetector>
      <Animated.View style={[styles.controls, { bottom: Animated.add(lift, 8) }]}>
        <IconButton icon="plus" label={t.zoomIn} onPress={zoom(1.5)} />
        <IconButton icon="minus" label={t.zoomOut} onPress={zoom(1 / 1.5)} />
        <IconButton icon="full" label={t.circleResetZoom} onPress={onReset} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: '#FFFFFF', borderTopWidth: 3, borderColor: theme.ink },
  noteBar: { position: 'absolute', top: 6, left: 8, right: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 8, backgroundColor: theme.card, borderWidth: 2, borderColor: theme.ink },
  barText: { flex: 1, fontSize: size.small, color: theme.sub },
  barButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 28 },
  frame: { ...StyleSheet.absoluteFill },
  canvas: { flex: 1, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  controls: { position: 'absolute', right: 8, flexDirection: 'row', gap: 8 },
  offline: { padding: 24, paddingTop: 60, textAlign: 'center', color: theme.sub },
  offlineBox: { alignItems: 'center', gap: 8 },
  pin: { position: 'absolute', width: 12, height: 12, borderWidth: 2, borderColor: theme.ink },
  ring: { position: 'absolute', borderWidth: 3, borderColor: theme.accent, backgroundColor: 'rgba(255,201,74,0.28)' },
  label: { position: 'absolute', height: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.ink },
  labelText: { fontSize: size.small },
  drawer: { position: 'absolute', bottom: 0, backgroundColor: theme.bg, borderWidth: 3, borderBottomWidth: 0, borderColor: theme.ink, elevation: 8, zIndex: 5 },
  head: { backgroundColor: theme.card, borderBottomWidth: 2, borderColor: theme.ink },
  grip: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 8, gap: 4, minHeight: 52 },
  gripRow: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  gripDot: { width: 8, height: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  list: { padding: 12, gap: 8, paddingBottom: 24 },
  card: { padding: 10, gap: 4 },
  sub: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
