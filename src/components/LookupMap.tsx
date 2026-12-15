// 摊位查询的单馆地图:同人桌位网格、企业展位、收藏高亮、路线直线、门标和标签点。
// 镜头和手势与 FloorMap 同一套(viewBox 缩放,任何倍率都清晰);桌位号用原生 Text 只叠在看得清的范围内。
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Svg, { Path, Rect } from 'react-native-svg';
import { CELL, type HallId, isCircleHall, type Pin } from '../lib/lookup';
import { type Box, type Camera, centerCamera, clampCamera, fitScale, mapToScreen, parseBox, screenToMap, type Size, viewBoxOf, zoomAt } from '../lib/mapGeometry';
import type { Gate, Stop } from '../lib/route';
import { site } from '../lib/site';
import { size as fontSize, theme } from '../theme';
import { FloorShapes } from './FloorMap';
import { Txt } from './pixel';
import { IconButton } from './ui';
import { useI18n } from '../state/lang';
import { useMapStyle } from '../state/mapStyle';
import { Blip, radar as radarColors, RadarEdge, RadarGrid, RadarPulse, RadarShell } from './Radar';

export interface MapCell {
  /** 同人桌位码 / 企业展位号 */
  booth: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 当天公开名录里有社团,或本站有记录 */
  filled: boolean;
  saved: boolean;
}
export interface BlockLabel {
  letter: string;
  x: number;
  y: number;
}

interface Props {
  hall: HallId;
  cells: MapCell[];
  blocks: BlockLabel[];
  selected: string;
  focusToken: string;
  pins: Pin[];
  gates: Gate[];
  /** 当前路线的站(用来标序号)和同馆内的连线 */
  stops: Stop[];
  legs: [Stop, Stop][];
  activeStop: string;
  marking: boolean;
  /** 点到桌位/展位/门/标签点;空串是点了空白处 */
  onSelect: (key: string) => void;
  onMark: (x: number, y: number) => void;
  reset: string;
}

/** 一个格子在屏幕上至少这么宽才写桌位号 */
const LABEL_PX = 20;

export const hallBox = (hall: HallId, grid: Record<string, [number, number, unknown]>): Box =>
  isCircleHall(hall) ? { x: 0, y: 0, w: grid[hall][0], h: grid[hall][1] } : parseBox(site.floorDefs[hall as 'w' | 's'].box);

const rectPath = (c: { x: number; y: number; w: number; h: number }) => `M${c.x - c.w / 2} ${c.y - c.h / 2}h${c.w}v${c.h}h${-c.w}z`;

export function LookupMap(props: Props & { box: Box }) {
  const { hall, box, cells, selected, focusToken, onSelect, onMark, marking } = props;
  const { t } = useI18n();
  const { radar } = useMapStyle();
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: 0 });
  const move = (next: (c: Camera) => Camera) => view && setCamera((c) => clampCamera(next(c), box, view));

  // 切馆、重置、点名跳转时重新取景;面板开合改变了高度时,有选中就对准它
  const framed = useRef('');
  const framedSize = useRef('');
  useEffect(() => {
    if (!view) return;
    const key = `${hall}|${focusToken}|${props.reset}`;
    const resized = framedSize.current !== `${view.width}x${view.height}`;
    framedSize.current = `${view.width}x${view.height}`;
    const chosen = cells.find((c) => c.booth === selected);
    const fit = fitScale(box, view);
    if (framed.current === key) {
      if (resized && chosen) setCamera((c) => centerCamera(box, view, [chosen.x, chosen.y], Math.max(c.scale, fit * 3), 0));
      else if (resized) setCamera((c) => clampCamera(c, box, view));
      return;
    }
    framed.current = key;
    setCamera(chosen && focusToken ? centerCamera(box, view, [chosen.x, chosen.y], fit * (isCircleHall(hall) ? 5 : 3.2), 0) : clampCamera({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: fit }, box, view));
  }, [view, hall, focusToken, props.reset, selected, cells, box]);

  const pan = usePanGesture({ runOnJS: true, minDistance: 6, averageTouches: true, onUpdate: (e) => move((c) => ({ ...c, cx: c.cx - e.changeX / c.scale, cy: c.cy - e.changeY / c.scale })) });
  const pinch = usePinchGesture({ runOnJS: true, onUpdate: (e) => view && move((c) => zoomAt(c, view, e.scaleChange, e.focalX, e.focalY)) });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 10,
    onDeactivate: (e) => {
      if (!view || e.canceled) return;
      const p = screenToMap(camera, view, e.x, e.y);
      if (marking) return onMark(p.x, p.y);
      const near = (x: number, y: number) => Math.hypot((x - p.x) * camera.scale, (y - p.y) * camera.scale) < 22;
      const gate = props.gates.find((g) => near(g.x, g.y));
      if (gate) return onSelect(`@${gate.code}`);
      const pin = props.pins.find((g) => g.side === hall && near(g.x, g.y));
      if (pin) return onSelect(`pin:${pin.key}`);
      // 手指容差 14 点;落在多个格子范围内时取中心最近的
      const pad = 14 / camera.scale;
      let hit: MapCell | undefined;
      let best = Infinity;
      for (const c of cells) {
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (Math.abs(c.x - p.x) <= c.w / 2 + pad && Math.abs(c.y - p.y) <= c.h / 2 + pad && d < best) {
          hit = c;
          best = d;
        }
      }
      onSelect(hit?.booth ?? '');
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  const onLayout = (e: LayoutChangeEvent) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const zoomButton = (factor: number) => () => view && move((c) => zoomAt(c, view, factor, view.width / 2, view.height / 2));

  const ready = !!view && camera.scale > 0;
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout} collapsable={false}>
          {ready && radar ? <RadarGrid width={view!.width} height={view!.height} scale={camera.scale} originX={mapToScreen(camera, view!, 0, 0).left} originY={mapToScreen(camera, view!, 0, 0).top} /> : null}
          {ready ? (
            <Svg style={radar ? StyleSheet.absoluteFill : undefined} width={view!.width} height={view!.height} viewBox={viewBoxOf(camera, view!)}>
              {radar ? (
                <RadarCells cells={cells} box={box} scale={camera.scale} />
              ) : (
                <>
                  <Backdrop hall={hall} box={box} />
                  <Cells cells={cells} selected={selected} circle={isCircleHall(hall)} />
                </>
              )}
              <Overlay {...props} camera={camera} />
            </Svg>
          ) : null}
          {ready && radar ? <RadarSelected cells={cells} selected={selected} camera={camera} view={view!} /> : null}
          {ready ? <Labels {...props} camera={camera} view={view!} radar={radar} /> : null}
          {radar ? <RadarShell /> : null}
        </View>
      </GestureDetector>
      <View style={styles.controls}>
        <IconButton icon="plus" label={t.zoomIn} onPress={zoomButton(1.6)} />
        <IconButton icon="minus" label={t.zoomOut} onPress={zoomButton(1 / 1.6)} />
        <IconButton icon="full" label={t.fit} onPress={() => view && setCamera(clampCamera({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: 0 }, box, view))} />
      </View>
    </View>
  );
}

const Backdrop = memo(function Backdrop({ hall, box }: { hall: HallId; box: Box }) {
  return isCircleHall(hall) ? (
    <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill={theme.floor} stroke={theme.ink} strokeWidth={2} />
  ) : (
    <FloorShapes floor={hall as 'w' | 's'} />
  );
});

/** 所有格子按状态合成 4 条路径:空位、有社团、收藏、选中 */
const Cells = memo(function Cells({ cells, selected, circle }: { cells: MapCell[]; selected: string; circle: boolean }) {
  const paths = useMemo(() => {
    const out = { empty: '', filled: '', saved: '' };
    for (const c of cells) out[c.saved ? 'saved' : c.filled ? 'filled' : 'empty'] += rectPath(c);
    return out;
  }, [cells]);
  const chosen = cells.find((c) => c.booth === selected);
  const stroke = circle ? 0.45 : 1.2;
  return (
    <>
      <Path d={paths.empty} fill={theme.sunken} stroke={theme.ink} strokeWidth={stroke} />
      <Path d={paths.filled} fill={circle ? theme.card : theme.booth} stroke={theme.ink} strokeWidth={stroke} />
      <Path d={paths.saved} fill={theme.pink} stroke={theme.ink} strokeWidth={stroke} />
      {chosen ? <Path d={rectPath(chosen)} fill={theme.yellow} stroke={theme.ink} strokeWidth={stroke * 2} /> : null}
    </>
  );
});

/** 雷达图:每个桌位/展位一个点,合成三条路径。全图时点很小不抢眼,放大后变成可点的光点。 */
const RadarCells = memo(function RadarCells({ cells, box, scale }: { cells: MapCell[]; box: Box; scale: number }) {
  const paths = useMemo(() => {
    const out = { empty: '', filled: '', saved: '' };
    for (const c of cells) {
      const r = Math.min(c.w, c.h) * 0.36;
      out[c.saved ? 'saved' : c.filled ? 'filled' : 'empty'] += `M${c.x - r} ${c.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
    }
    return out;
  }, [cells]);
  return (
    <>
      <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke={radarColors.faint} strokeWidth={1.5 / scale} opacity={0.7} />
      <Path d={paths.empty} fill={radarColors.faint} opacity={0.45} />
      <Path d={paths.filled} fill={radarColors.dot} stroke={radarColors.glow} strokeOpacity={0.35} strokeWidth={2.5 / Math.max(scale, 1)} />
      <Path d={paths.saved} fill={theme.pink} stroke={radarColors.dot} strokeWidth={1.5 / Math.max(scale, 1)} />
    </>
  );
});

function RadarSelected({ cells, selected, camera, view }: { cells: MapCell[]; selected: string; camera: Camera; view: Size }) {
  const c = cells.find((x) => x.booth === selected);
  if (!c) return null;
  const p = mapToScreen(camera, view, c.x, c.y);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <RadarPulse left={p.left} top={p.top} />
      <Blip left={p.left} top={p.top} r={9} ring={radarColors.user} />
      <RadarEdge left={p.left} top={p.top} width={view.width} height={view.height} />
    </View>
  );
}

/** 路线连线(屏幕上固定粗细) */
function Overlay({ legs, camera }: Props & { camera: Camera }) {
  if (!legs.length) return null;
  const d = legs.map(([p, q]) => `M${p.x} ${p.y}L${q.x} ${q.y}`).join('');
  return <Path d={d} fill="none" stroke={theme.cos} strokeWidth={3 / camera.scale} strokeDasharray={`${8 / camera.scale} ${5 / camera.scale}`} />;
}

function Labels(props: Props & { camera: Camera; view: Size; radar: boolean }) {
  const { cells, blocks, camera, view, selected, stops, activeStop, pins, hall, gates } = props;
  const at = (x: number, y: number) => mapToScreen(camera, view, x, y);
  const inside = (p: { left: number; top: number }, pad = 20) => p.left > -pad && p.left < view.width + pad && p.top > -pad && p.top < view.height + pad;
  const sample = cells[0];
  const cellPx = (sample ? Math.min(sample.w, sample.h) : CELL) * camera.scale;
  const codes: { booth: string; left: number; top: number }[] = [];
  if (cellPx >= LABEL_PX) {
    for (const c of cells) {
      const p = at(c.x, c.y);
      if (inside(p)) codes.push({ booth: c.booth, ...p });
      if (codes.length >= 160) break;
    }
  }
  const letters = cellPx < LABEL_PX && isCircleHall(hall) ? blocks.map((b) => ({ ...b, ...at(b.x, b.y) })).filter((b) => inside(b)) : [];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {letters.map((b) => (
        <Txt key={b.letter} style={[styles.block, { left: b.left - 12, top: b.top - 12 }, props.radar && { color: radarColors.text }]}>{b.letter}</Txt>
      ))}
      {codes.map((c) => (
        <Txt key={c.booth} numberOfLines={1} style={[styles.code, { left: c.left - 22, top: c.top - 8 }, c.booth === selected && { color: theme.ink }, props.radar && styles.codeRadar]}>{c.booth}</Txt>
      ))}
      {gates.map((g) => {
        const p = at(g.x, g.y);
        return inside(p) ? (
          <View key={g.code} style={[styles.gate, { left: p.left - 17, top: p.top - 10 }, g.official ? null : { opacity: 0.8 }, `@${g.code}` === selected && { backgroundColor: theme.accent }]}>
            <Txt style={styles.gateText}>{g.code}</Txt>
          </View>
        ) : null;
      })}
      {pins
        .filter((p) => p.side === hall)
        .map((p) => {
          const s = at(p.x, p.y);
          return inside(s, 80) ? (
            <View key={p.key} style={[styles.pin, { left: s.left - 6, top: s.top - 6 }, `pin:${p.key}` === selected && { backgroundColor: theme.yellow }]}>
              <Txt style={styles.pinText} numberOfLines={1}>{p.name || '·'}</Txt>
            </View>
          ) : null;
        })}
      {stops
        .filter((s) => s.kind !== 'gate' && s.hall === hall)
        .map((s) => {
          const p = at(s.x, s.y);
          return inside(p) ? (
            <View key={s.id} style={[styles.stop, { left: p.left - 13, top: p.top - 30 }, s.id === activeStop && { backgroundColor: theme.accent }]}>
              <Txt style={styles.stopText}>{s.order}</Txt>
            </View>
          ) : null;
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 8 },
  block: { position: 'absolute', width: 24, textAlign: 'center', color: theme.west, fontSize: fontSize.large },
  code: { position: 'absolute', width: 44, textAlign: 'center', color: theme.sub, fontSize: 12 },
  codeRadar: { color: theme.ink },
  gate: { position: 'absolute', width: 34, height: 20, backgroundColor: theme.west, borderWidth: 1, borderColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  gateText: { color: '#FFFFFF', fontSize: 12 },
  pin: { position: 'absolute', minWidth: 12, height: 12, maxWidth: 96, backgroundColor: theme.pink, borderWidth: 2, borderColor: theme.ink, paddingHorizontal: 2, justifyContent: 'center' },
  pinText: { fontSize: 12, marginTop: 14, color: theme.ink, backgroundColor: theme.card, paddingHorizontal: 2 },
  stop: { position: 'absolute', width: 26, height: 26, borderRadius: 13, backgroundColor: theme.cos, borderWidth: 2, borderColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  stopText: { color: '#FFFFFF', fontSize: 14 },
});
