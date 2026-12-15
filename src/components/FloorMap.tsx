// 像素风展位图:用 viewBox 做缩放/平移(任何倍率都清晰),点击用坐标命中,一只手可操作。
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Svg, { Defs, G, Path, Pattern, Rect } from 'react-native-svg';
import { type Booth, type Camera, clampCamera, fitScale, hitBooth, layoutBooths, mapToScreen, parseBox, screenToMap, type Size, viewBoxOf, zoomAt } from '../lib/mapGeometry';
import type { BoothFeature } from '../lib/model';
import { type FloorKey, site } from '../lib/site';
import { size as fontSize, theme } from '../theme';
import { Txt } from './pixel';
import { IconButton } from './ui';
import { useI18n } from '../state/lang';
import { useMapStyle } from '../state/mapStyle';
import { clusterPoints } from '../lib/radar';
import { Blip, radar as radarColors, RadarEdge, RadarGrid, RadarPulse, RadarShell } from './Radar';

export interface BoothMark {
  name: string;
  /** 类型:一般 / 有 Coser(红)/ 有活动(紫)/ 两者(红紫各半) */
  feature: BoothFeature;
  /** 有无料,右下角加绿色角标 */
  gift: boolean;
  /** 在当前筛选之外,淡化显示 */
  dim: boolean;
  favorite: boolean;
  /** 所选日期已公布的 Coser 人数,雷达图里标在点旁 */
  cosers: number;
}

/** 方块底色和左右半边的颜色(两者都有时左红右紫) */
export const featureColor = (f: BoothFeature) => (f === 'plain' ? theme.booth : f === 'event' ? theme.photo : theme.accent);
const marked = (m?: BoothMark) => !!m && !m.dim && (m.feature !== 'plain' || m.gift);

/** 雷达图里两个点在屏幕上近于这个距离就并成一个 */
const MERGE_PX = 26;

/** 当前镜头下的点簇。选中的展台单独画,不参与合并;有内容的优先做锚点。 */
function radarClusters(booths: Booth[], marks: Map<string, BoothMark>, selected: string, camera: Camera, view: Size) {
  const rank = (b: Booth) => (marks.get(b.num)?.favorite ? 2 : marked(marks.get(b.num)) ? 1 : 0);
  const points = booths
    .filter((b) => b.num !== selected)
    .sort((a, z) => rank(z) - rank(a))
    .map((b) => ({ ...mapToScreen(camera, view, b.x, b.y), item: b }))
    .filter((p) => p.left > -30 && p.left < view.width + 30 && p.top > -30 && p.top < view.height + 30);
  return clusterPoints(points, MERGE_PX);
}

interface Props {
  floor: FloorKey;
  marks: Map<string, BoothMark>;
  selected: string;
  /** 变化时把镜头移到 selected */
  focusToken: string;
  /** 弹窗盖住的底部比例,选中的展位要挪到它上面 */
  covered: number;
  onSelect: (num: string) => void;
}

/** 放大到这个倍率(屏幕点/地图单位)才叠加名称 */
const LABEL_AT = 0.9;

// react-native-svg 在安卓上每画一段自定义字体文字都重读字体文件,整张图要十几秒,
// 所以展位号用自绘的 3x5 点阵数字,中文名称用原生 Text 叠在上面。
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

function digitsPath(num: string, cx: number, cy: number, u: number) {
  let x = cx - ((num.length * 4 - 1) * u) / 2;
  let d = '';
  for (const ch of num) {
    const bits = DIGITS[Number(ch)];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') d += `M${x + (i % 3) * u} ${cy - 2.5 * u + Math.floor(i / 3) * u}h${u}v${u}h${-u}z`;
    x += 4 * u;
  }
  return d;
}

export function FloorMap({ floor, marks, selected, focusToken, covered, onSelect }: Props) {
  const def = site.floorDefs[floor];
  const { t, label } = useI18n();
  const { radar } = useMapStyle();
  const box = useMemo(() => parseBox(def.box), [def]);
  const booths = useMemo(
    () => layoutBooths(Object.entries(site.officialPositions).filter(([, p]) => p[0] === floor).map(([num, [, x, y]]) => ({ num, x, y }))),
    [floor],
  );
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: 0 });
  const move = (next: (c: Camera) => Camera) => view && setCamera((c) => clampCamera(next(c), box, view));

  // 首次布局、切换楼层时铺满;从别处跳来时对准目标展位。弹窗开合引起的尺寸变化不重置镜头
  const framed = useRef('');
  const framedWidth = useRef(0);
  useEffect(() => {
    if (!view) return;
    const key = `${floor}|${focusToken}`;
    const resized = framedWidth.current !== view.width;
    framedWidth.current = view.width;
    if (framed.current === key) {
      // 折叠/展开或侧边面板开合改变了宽度:收回到合法范围,有选中展位就对准它
      if (!resized) return;
      const chosen = booths.find((b) => b.num === selected);
      setCamera((c) =>
        clampCamera(chosen ? { cx: chosen.x, cy: chosen.y, scale: Math.max(c.scale, fitScale(box, view) * 2) } : c, box, view),
      );
      return;
    }
    framed.current = key;
    const target = focusToken ? booths.find((b) => b.num === selected) : undefined;
    const fit = fitScale(box, view);
    setCamera(
      clampCamera(
        target ? { cx: target.x, cy: target.y, scale: fit * 3.4 } : { cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: fit },
        box,
        view,
      ),
    );
  }, [view, floor, focusToken, selected, booths, box]);

  // 弹窗打开时,把选中展位移到未被遮挡区域的中央(允许超出地图边界)
  useEffect(() => {
    const target = booths.find((b) => b.num === selected);
    if (!view || !target || !covered) return;
    setCamera((c) => {
      const scale = Math.max(c.scale, fitScale(box, view) * 2);
      return { scale, cx: target.x, cy: target.y + (view.height * covered) / 2 / scale };
    });
  }, [selected, covered, view, booths, box]);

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
      const p = screenToMap(camera, view, e.x, e.y);
      if (radar) {
        const chosen = booths.find((b) => b.num === selected);
        if (chosen && Math.hypot(chosen.x - p.x, chosen.y - p.y) * camera.scale < 22) return onSelect(chosen.num);
        let best: ReturnType<typeof radarClusters>[number] | null = null;
        let bestD = 26;
        for (const c of radarClusters(booths, marks, selected, camera, view)) {
          const d = Math.hypot(c.left - e.x, c.top - e.y);
          if (d < bestD) {
            best = c;
            bestD = d;
          }
        }
        if (!best) return onSelect('');
        // 合并点:先放大到能分开;已经放到最大就直接打开锚点那一家
        const next = clampCamera(zoomAt(camera, view, 2, best.left, best.top), box, view);
        if (best.items.length > 1 && next.scale > camera.scale * 1.05) return setCamera(next);
        return onSelect(best.items[0].num);
      }
      const hit = hitBooth(booths, p.x, p.y, 22 / camera.scale);
      onSelect(hit?.num ?? '');
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setView({ width, height });
  };
  const zoomButton = (factor: number) => () => view && move((c) => zoomAt(c, view, factor, view.width / 2, view.height / 2));

  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout} collapsable={false} accessibilityLabel={t.floorMap(label(def.label))}>
          {view && camera.scale > 0 ? (
            radar ? (
              <RadarLayer floor={floor} booths={booths} marks={marks} selected={selected} camera={camera} view={view} />
            ) : (
              <Svg width={view.width} height={view.height} viewBox={viewBoxOf(camera, view)}>
                <FloorShapes floor={floor} />
                <Booths booths={booths} marks={marks} selected={selected} />
              </Svg>
            )
          ) : null}
          {view && camera.scale > 0 && !radar ? <Labels floor={floor} booths={booths} marks={marks} selected={selected} camera={camera} view={view} /> : null}
          {radar ? <RadarShell /> : null}
        </View>
      </GestureDetector>
      <View style={[styles.controls, { bottom: 10 + covered * (view?.height ?? 0) }]}>
        <IconButton icon="plus" label={t.zoomIn} onPress={zoomButton(1.6)} />
        <IconButton icon="minus" label={t.zoomOut} onPress={zoomButton(1 / 1.6)} />
        <IconButton icon="full" label={t.fit} onPress={() => move((c) => ({ ...c, scale: 0 }))} />
      </View>
    </View>
  );
}

function RadarLayer({ floor, booths, marks, selected, camera, view }: { floor: FloorKey; booths: Booth[]; marks: Map<string, BoothMark>; selected: string; camera: Camera; view: Size }) {
  const origin = mapToScreen(camera, view, 0, 0);
  const chosen = booths.find((b) => b.num === selected);
  const at = chosen ? mapToScreen(camera, view, chosen.x, chosen.y) : null;
  const ring = (m?: BoothMark) => (!m || m.dim ? undefined : m.favorite ? theme.star : m.feature !== 'plain' ? featureColor(m.feature) : m.gift ? radarColors.gift : undefined);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <RadarGrid width={view.width} height={view.height} scale={camera.scale} originX={origin.left} originY={origin.top} />
      <Svg style={StyleSheet.absoluteFill} width={view.width} height={view.height} viewBox={viewBoxOf(camera, view)}>
        {site.floorDefs[floor].shapes.map(([tag, a], i) => (tag === 'path' ? <Path key={i} d={String(a.d)} fill="none" stroke={radarColors.faint} strokeWidth={1.5 / camera.scale} opacity={0.7} /> : null))}
      </Svg>
      {radarClusters(booths, marks, selected, camera, view).map((c) => {
        const lead = marks.get(c.items[0].num);
        const bright = c.items.some((b) => marked(marks.get(b.num)) || marks.get(b.num)?.favorite);
        const cosers = c.items.reduce((n, b) => n + (marks.get(b.num)?.dim ? 0 : (marks.get(b.num)?.cosers ?? 0)), 0);
        return <Blip key={c.items[0].num} left={c.left} top={c.top} r={bright ? (c.items.length > 1 ? 9 : 7) : 4.5} ring={ring(lead)} count={cosers} dim={!bright} />;
      })}
      {at ? (
        <>
          <RadarPulse left={at.left} top={at.top} />
          <Blip left={at.left} top={at.top} r={10} ring={radarColors.user} count={marks.get(selected)?.cosers} />
          <RadarEdge left={at.left} top={at.top} width={view.width} height={view.height} />
        </>
      ) : null}
    </View>
  );
}

export const FloorShapes = memo(function FloorShapes({ floor }: { floor: FloorKey }) {
  return (
    <G>
      <Defs>
        <Pattern id="tiles" x={0} y={0} width={24} height={24} patternUnits="userSpaceOnUse">
          <Rect x={0} y={0} width={24} height={24} fill={theme.floor} />
          <Rect x={0} y={0} width={12} height={12} fill={theme.grid} />
          <Rect x={12} y={12} width={12} height={12} fill={theme.grid} />
        </Pattern>
      </Defs>
      {site.floorDefs[floor].shapes.map(([tag, a, label], i) => {
        if (tag === 'path') return <Path key={i} d={String(a.d)} fill="url(#tiles)" stroke={theme.ink} strokeWidth={5} />;
        if (tag === 'rect')
          return <Rect key={i} x={a.x} y={a.y} width={a.width} height={a.height} fill={theme.sunken} stroke={theme.ink} strokeWidth={2} />;
        return null;
      })}
    </G>
  );
});

/** 馆名和放大后的展台名。按重要程度放置,放不下的不显示。 */
function Labels(props: { floor: FloorKey; booths: Booth[]; marks: Map<string, BoothMark>; selected: string; camera: Camera; view: Size }) {
  const { floor, booths, marks, selected, camera, view } = props;
  const { label: fixed } = useI18n();
  const toScreen = (x: number, y: number) => ({ left: (x - camera.cx) * camera.scale + view.width / 2, top: (y - camera.cy) * camera.scale + view.height / 2 });
  const placed: { left: number; top: number; width: number }[] = [];
  const names: { num: string; name: string; left: number; top: number; width: number }[] = [];
  if (camera.scale >= LABEL_AT) {
    const rank = (b: Booth) => (b.num === selected ? 3 : marks.get(b.num)?.favorite ? 2 : marked(marks.get(b.num)) ? 1 : 0);
    for (const b of [...booths].sort((a, z) => rank(z) - rank(a))) {
      const mark = marks.get(b.num);
      if (!mark) continue;
      const chars = [...mark.name];
      const name = chars.length > 7 ? chars.slice(0, 6).join('') + '…' : mark.name;
      // 汉字/假名按全宽、拉丁字母按半宽估算
      const width = Math.ceil([...name].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? fontSize.small : fontSize.small * 0.62), 0)) + 8;
      const at = toScreen(b.x, b.y + b.size / 2);
      const left = at.left - width / 2;
      const top = at.top + 2;
      if (at.left < 0 || at.left > view.width || top < 0 || top > view.height - 20) continue;
      if (placed.some((p) => left < p.left + p.width + 2 && left + width + 2 > p.left && Math.abs(top - p.top) < 21)) continue;
      placed.push({ left, top, width });
      names.push({ num: b.num, name, left, top, width });
    }
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {site.floorDefs[floor].shapes.map(([tag, a, label], i) =>
        tag === 'text' ? <Txt key={i} style={[styles.hall, toScreen(Number(a.x), Number(a.y) - 20)]}>{fixed(String(label))}</Txt> : null,
      )}
      {names.map((n) => (
        <View key={n.num} style={[styles.label, { left: n.left, top: n.top, width: n.width }]}>
          <Txt style={styles.labelText} numberOfLines={1}>{n.name}</Txt>
        </View>
      ))}
    </View>
  );
}

const Booths = memo(function Booths(props: {
  booths: ReturnType<typeof layoutBooths>;
  marks: Map<string, BoothMark>;
  selected: string;
}) {
  const { booths, marks, selected } = props;
  const chosen = booths.find((b) => b.num === selected);
  return (
    <G>
      {booths.map((b) => {
        const mark = marks.get(b.num);
        const half = b.size / 2;
        const u = b.size / 10;
        const x = b.x - half;
        const y = b.y - half;
        // 缺角方块 + 右下硬阴影
        const shape = (dx: number) =>
          `M${x + u + dx} ${y + dx}h${b.size - 2 * u}v${u}h${u}v${b.size - 2 * u}h${-u}v${u}h${-(b.size - 2 * u)}v${-u}h${-u}v${-(b.size - 2 * u)}h${u}z`;
        const feature = mark?.feature ?? 'plain';
        const picked = b.num === selected;
        const text = feature === 'plain' ? theme.ink : '#FFFFFF';
        // 两者都有:左半红、右半紫,各自缺角,再描一圈外框
        const halfShape = (right: boolean) => {
          const cx = x + b.size / 2;
          return right
            ? `M${cx} ${y}h${b.size / 2 - u}l${u} ${u}v${b.size - 2 * u}l${-u} ${u}h${-(b.size / 2 - u)}z`
            : `M${x + u} ${y}h${b.size / 2 - u}v${b.size}h${-(b.size / 2 - u)}l${-u} ${-u}v${-(b.size - 2 * u)}z`;
        };
        return (
          <G key={b.num} opacity={mark?.dim ? 0.38 : 1}>
            <Path d={shape(u)} fill={theme.ink} opacity={0.3} />
            {feature === 'both' && !picked ? (
              <>
                <Path d={halfShape(false)} fill={theme.accent} />
                <Path d={halfShape(true)} fill={theme.photo} />
                <Path d={shape(0)} fill="none" stroke={theme.ink} strokeWidth={u * 0.8} />
              </>
            ) : (
              <Path d={shape(0)} fill={picked ? theme.yellow : featureColor(feature)} stroke={theme.ink} strokeWidth={u * 0.8} />
            )}
            <Path
              d={digitsPath(b.num, b.x, b.y, Math.min((b.size * 0.76) / (b.num.length * 4 - 1), b.size * 0.09))}
              fill={picked ? theme.ink : text}
            />
            {mark?.gift ? <Path d={giftAt(x, y + b.size, u * 0.8)} fill={theme.gift} stroke={theme.ink} strokeWidth={u * 0.3} /> : null}
            {mark?.favorite ? <Path d={starAt(x + b.size, y, u * 0.7)} fill={theme.star} stroke={theme.ink} strokeWidth={u * 0.3} /> : null}
          </G>
        );
      })}
      {chosen ? <Path d={arrowAt(chosen.x, chosen.y - chosen.size / 2 - 3, chosen.size / 8)} fill={theme.accent} stroke={theme.ink} strokeWidth={chosen.size / 16} /> : null}
    </G>
  );
});

/** 无料角标:左下角的绿色小方块,中间一个白色十字 */
const giftAt = (cx: number, cy: number, u: number) => `M${cx - 2 * u} ${cy - 3 * u}h${5 * u}v${5 * u}h${-5 * u}z`;
const starAt = (cx: number, cy: number, u: number) =>
  `M${cx - u} ${cy - 4 * u}h${2 * u}v${2 * u}h${3 * u}v${2 * u}h${-2 * u}v${2 * u}h${u}v${3 * u}h${-2 * u}v${-u}h${-2 * u}v${u}h${-2 * u}v${-3 * u}h${u}v${-2 * u}h${-2 * u}v${-2 * u}h${3 * u}z`;
const arrowAt = (cx: number, tip: number, u: number) =>
  `M${cx - u} ${tip - 6 * u}h${2 * u}v${3 * u}h${2 * u}v${u}h${-u}v${u}h${-u}v${u}h${-2 * u}v${-u}h${-u}v${-u}h${-u}v${-u}h${2 * u}z`;

const styles = StyleSheet.create({
  controls: { position: 'absolute', right: 10, flexDirection: 'row', gap: 8 },
  hall: { position: 'absolute', color: theme.sub, fontSize: fontSize.large },
  label: { position: 'absolute', height: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.ink },
  labelText: { fontSize: fontSize.small },
});
