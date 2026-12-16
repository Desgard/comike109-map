// 逛展路线用的全馆联图:三个区(东 1F / 西南 1F / 企业 4F)放在同一张图里,画桌位、路线通道和站号。
// 镜头与手势沿用摊位查询那一套(viewBox 缩放);文字都用原生 Text 叠在上面(安卓上 svg 文字很慢)。
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { ATLAS, EAST_BRIDGE, type Leg, sheetFloors, tablesOn, UPPER_BRIDGE, type XY } from '../lib/aisle';
import { loadLookup } from '../lib/lookup';
import { type Box, type Camera, clampCamera, fitScale, mapToScreen, type Size, viewBoxOf, zoomAt } from '../lib/mapGeometry';
import { type Sheet, type Stop, world } from '../lib/route';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { IconButton } from './ui';

/** 全图装下整张联图后还要能放大到看清单排桌位 */
const MAX_ZOOM = 45;
const SHEET_COLOR: Record<Sheet, string> = { east: theme.other, ws: theme.south, corp: theme.west };
const HALL_LABELS: [string, number, number][] = [
  ['e3', 198, 40], ['e2', 624, 40], ['e1', 1052, 40], ['e7', -297, 1070],
  ['w1', 1804, 40], ['w2', 2358, 40], ['s2', 2335, -872], ['s1', 2335, -484],
  ['w', 3520, 900], ['s', 4000, -200],
];

const line = (points: XY[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

interface Props {
  day: string;
  /** 含入场口 */
  stops: Stop[];
  /** legs[i] 是 stops[i] -> stops[i+1];还没算完的位置是 undefined */
  legs: (Leg | undefined)[];
  /** 高亮的一段(起点下标);-1 不高亮 */
  active: number;
  /** 镜头要框住的范围;token 变了才重新取景 */
  frame: { box: Box; token: string };
  height: number;
}

function cameraFor(box: Box, view: Size): Camera {
  return clampTo({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: fitScale(box, view) * 0.95 }, view);
}

function clampTo(c: Camera, view: Size): Camera {
  const min = fitScale(ATLAS, view);
  const scale = Math.min(min * MAX_ZOOM, Math.max(min, c.scale));
  // clampCamera 自带 8 倍上限,这里只借它夹平移:给它一张按倍率折算过的图
  const k = scale / Math.min(scale, min * 8);
  const scaled = clampCamera({ cx: c.cx * k, cy: c.cy * k, scale: scale / k }, { x: ATLAS.x * k, y: ATLAS.y * k, w: ATLAS.w * k, h: ATLAS.h * k }, view);
  return { scale, cx: scaled.cx / k, cy: scaled.cy / k };
}

export function TourMap({ day, stops, legs, active, frame, height }: Props) {
  const { t } = useI18n();
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: 0, cy: 0, scale: 0 });
  const framed = useRef('');
  useEffect(() => {
    if (!view || framed.current === frame.token) return;
    framed.current = frame.token;
    setCamera(cameraFor(frame.box, view));
  }, [view, frame]);
  const move = (next: (c: Camera) => Camera) => view && setCamera((c) => clampTo(next(c), view));
  const pan = usePanGesture({ runOnJS: true, minDistance: 6, averageTouches: true, onUpdate: (e) => move((c) => ({ ...c, cx: c.cx - e.changeX / c.scale, cy: c.cy - e.changeY / c.scale })) });
  const pinch = usePinchGesture({ runOnJS: true, onUpdate: (e) => view && move((c) => zoomAt(c, view, e.scaleChange, e.focalX, e.focalY)) });
  const gesture = useSimultaneousGestures(pan, pinch);
  const onLayout = (e: LayoutChangeEvent) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const zoomButton = (factor: number) => () => view && move((c) => zoomAt(c, view, factor, view.width / 2, view.height / 2));
  const ready = !!view && camera.scale > 0;
  const at = (x: number, y: number) => mapToScreen(camera, view!, x, y);
  const inside = (p: { left: number; top: number }) => p.left > -30 && p.left < view!.width + 30 && p.top > -30 && p.top < view!.height + 30;
  const current = active >= 0 ? [stops[active]?.id, stops[active + 1]?.id] : [];

  return (
    <View style={[styles.frame, { height }]}>
      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout} collapsable={false}>
          {ready ? (
            <Svg width={view!.width} height={view!.height} viewBox={viewBoxOf(camera, view!)}>
              <Backdrop day={day} scale={camera.scale} />
              <Routes legs={legs} active={active} scale={camera.scale} />
            </Svg>
          ) : null}
          {ready ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {HALL_LABELS.map(([hall, x, y]) => {
                const p = at(x, y);
                return inside(p) ? <Txt key={hall} style={[styles.hall, { left: p.left - 62, top: p.top - 9 }]} numberOfLines={1}>{t.hallNames[hall] ?? hall}</Txt> : null;
              })}
              {[...stops].reverse().map((s) => {
                const p = at(...world(s.hall, s.x, s.y));
                if (!inside(p)) return null;
                const hot = current.includes(s.id);
                return s.kind === 'gate' ? (
                  <View key={s.id} style={[styles.gate, { left: p.left - 19, top: p.top - 11 }]}>
                    <Txt style={styles.badgeText}>{s.gate!.code}</Txt>
                  </View>
                ) : (
                  <View key={s.id} style={[styles.stop, { left: p.left - 12, top: p.top - 12 }, hot && { backgroundColor: theme.accent }]}>
                    <Txt style={styles.badgeText}>{s.order}</Txt>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </GestureDetector>
      <View style={styles.controls}>
        <IconButton icon="plus" label={t.zoomIn} onPress={zoomButton(1.8)} />
        <IconButton icon="minus" label={t.zoomOut} onPress={zoomButton(1 / 1.8)} />
        <IconButton icon="full" label={t.fit} onPress={() => view && setCamera(cameraFor(frame.box, view))} />
      </View>
    </View>
  );
}

const Backdrop = memo(function Backdrop({ day, scale }: { day: string; scale: number }) {
  const floors = useMemo(() => {
    let hall = '';
    let link = '';
    for (const sheet of ['east', 'ws', 'corp'] as const) {
      for (const f of sheetFloors(sheet)) {
        const d = line(f.points) + 'Z';
        if (f.link) link += d;
        else hall += d;
      }
    }
    return { hall, link };
  }, []);
  const tables = useMemo(() => {
    const out: Record<Sheet, string> = { east: '', ws: '', corp: '' };
    for (const t of tablesOn(loadLookup(), day)) if (t.code) out[t.sheet] += `M${t.box.x} ${t.box.y}h${t.box.w}v${t.box.h}h${-t.box.w}z`;
    return out;
  }, [day]);
  const px = 1 / scale;
  return (
    <>
      <Path d={floors.link} fill="#E4ECFA" stroke={theme.ink} strokeWidth={px} />
      <Path d={floors.hall} fill={theme.floor} stroke={theme.ink} strokeWidth={1.5 * px} />
      {(Object.keys(tables) as Sheet[]).map((sheet) => <Path key={sheet} d={tables[sheet]} fill={SHEET_COLOR[sheet]} opacity={0.28} />)}
      <Path d={line(EAST_BRIDGE) + line(UPPER_BRIDGE)} fill="none" stroke={theme.sub} opacity={0.45} strokeWidth={1.5 * px} strokeDasharray={`${5 * px} ${5 * px}`} />
    </>
  );
});

function Routes({ legs, active, scale }: { legs: (Leg | undefined)[]; active: number; scale: number }) {
  const paths = useMemo(() => {
    const out = { walk: '', bridge: '', activeWalk: '', activeBridge: '' };
    legs.forEach((leg, i) => {
      if (!leg) return;
      const walk = leg.walks.map(line).join('');
      const bridge = leg.bridge.length ? line(leg.bridge) : '';
      if (i === active) {
        out.activeWalk += walk;
        out.activeBridge += bridge;
      } else {
        out.walk += walk;
        out.bridge += bridge;
      }
    });
    return out;
  }, [legs, active]);
  const px = 1 / scale;
  const stroke = (d: string, color: string, width: number, dash: number, opacity = 1) =>
    d ? <Path d={d} fill="none" stroke={color} strokeWidth={width * px} strokeDasharray={`${dash * px} ${dash * 0.6 * px}`} strokeLinejoin="round" opacity={opacity} /> : null;
  return (
    <>
      {stroke(paths.walk, theme.cos, 2, 6, 0.75)}
      {stroke(paths.bridge, theme.free, 2, 10, 0.75)}
      {stroke(paths.activeWalk, theme.accent, 3.5, 8)}
      {stroke(paths.activeBridge, theme.accent, 3.5, 12)}
    </>
  );
}

const styles = StyleSheet.create({
  frame: { borderTopWidth: 3, borderBottomWidth: 3, borderColor: theme.ink, backgroundColor: theme.bg },
  controls: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 8 },
  hall: { position: 'absolute', width: 124, textAlign: 'center', fontSize: 12, color: theme.sub },
  gate: { position: 'absolute', width: 38, height: 22, backgroundColor: theme.free, borderWidth: 2, borderColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  stop: { position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: theme.cos, borderWidth: 2, borderColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: size.small - 2 },
});
