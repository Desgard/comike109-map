// 会场内外的 COS 摄影区:官方区域图按区域放大查看,场外防灾公园是另画的位置示意。
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Svg, { Path, Rect } from 'react-native-svg';
import { type Box, type Camera, clampCamera, fitScale, type Size, viewBoxOf, zoomAt } from '../lib/mapGeometry';
import { useLayout } from '../lib/layout';
import { areaCast, timing } from '../lib/model';
import { site } from '../lib/site';
import { useData } from '../state/data';
import { size, theme } from '../theme';
import { PixelBox, Txt } from './pixel';
import { Card, Chips, IconButton, LinkButton } from './ui';

/** 官方区域图的原始尺寸,areas[*].box 以它为坐标 */
const POSTER = { width: 1414, height: 1000 };
// 网页里防灾公园示意图的文字(x, y 为基线)
const PARK_LABELS: [number, number, string][] = [
  [127, 81, '有明入口'], [119, 145, '有明医院'], [273, 157, 'COS 广场'], [269, 180, '南侧草地'],
  [229, 267, '南口'], [341, 269, '东南口'], [171, 302, '东京 Big Sight 方向'],
];

export function PhotoAreas() {
  const { height, wide } = useLayout();
  const { data } = useData();
  const [key, setKey] = useState('all');
  const area = site.areas[key];
  const cast = key === 'all' ? [] : areaCast(data.events, key);
  const { guide, pdf, park } = site.areaLinks;

  return (
    <View style={{ flex: 1 }}>
      <Chips value={key} options={Object.entries(site.areas).map(([k, a]): [string, string] => [k, a.name])} onChange={setKey} />
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
      <View style={wide ? { flex: 1 } : null}>
        <AreaView key={key} area={key} height={Math.round(height * (wide ? 0.6 : 0.38))} />
      </View>
      <ScrollView key={`info-${key}`} style={wide ? { flexGrow: 0, width: 360 } : null} contentContainerStyle={styles.info}>
        <Card>
          <Txt style={styles.title}>{area.name}</Txt>
          {area.where ? <Txt>{area.where}</Txt> : null}
          {area.hint ? <Txt>{area.hint}</Txt> : null}
          {area.hours ? (
            <View style={styles.days}>
              {area.hours.map((h, i) => (
                <View key={i} style={styles.dayCell}>
                  <Txt style={styles.sub}>12/{29 + i}</Txt>
                  <Txt style={styles.sub}>{h}</Txt>
                </View>
              ))}
            </View>
          ) : null}
          {key === 'park' ? (
            <Txt style={styles.sub}>禁止展开或使用灯架、三脚架和反光板;无更衣室。这里是位置示意,活动范围请以主办方原图为准。</Txt>
          ) : key !== 'all' ? (
            <Txt style={styles.sub}>拥挤时可能限制灯架、三脚架和反光板;开放时间可因天气和人流调整。</Txt>
          ) : null}
          <Txt style={styles.sub}>时间为日本时间。区域开放时间不代表 Coser 出场时间。</Txt>
          <View style={styles.links}>
            {key === 'park' ? (
              <>
                <LinkButton label="主办方地图原图" url={`${park}img/map-all.jpg`} />
                <LinkButton label="防灾公园活动与规则" url={`${park}#chui`} />
              </>
            ) : (
              <>
                <LinkButton label="Comiket 官方原图" url={guide} />
                <LinkButton label="开放时段及拍摄指南" url={pdf} />
              </>
            )}
          </View>
        </Card>
        {key === 'all' ? null : (
          <Card>
            <Txt style={styles.title}>已公开的 Coser 出场时间</Txt>
            {cast.length ? (
              cast.map((e) => (
                <View key={e.id} style={{ gap: 2 }}>
                  <Txt>{e.coser}</Txt>
                  <Txt style={styles.slot}>{e.state === 'cancelled' ? '已取消' : timing(e, '')}</Txt>
                  {e.source ? <LinkButton label="原始公告" url={e.source} /> : null}
                </View>
              ))
            ) : (
              <Txt style={styles.sub}>暂未收录地点明确的公开出场公告。</Txt>
            )}
          </Card>
        )}
      </ScrollView>
      </View>
    </View>
  );
}

function AreaView({ area, height }: { area: string; height: number }) {
  const [x, y, w, h] = site.areas[area].box;
  const box: Box = { x, y, w, h };
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: x + w / 2, cy: y + h / 2, scale: 0 });
  const [failed, setFailed] = useState(false);
  const move = (next: (c: Camera) => Camera) => view && setCamera((c) => clampCamera(next(c), box, view));
  useEffect(() => {
    if (view) setCamera((c) => clampCamera(c.scale ? c : { ...c, scale: fitScale(box, view) }, box, view));
  }, [view]);

  const pan = usePanGesture({
    runOnJS: true,
    averageTouches: true,
    onUpdate: (e) => move((c) => ({ ...c, cx: c.cx - e.changeX / c.scale, cy: c.cy - e.changeY / c.scale })),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => view && move((c) => zoomAt(c, view, e.scaleChange, e.focalX, e.focalY)),
  });
  const gesture = useSimultaneousGestures(pan, pinch);
  const onLayout = (e: LayoutChangeEvent) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const zoom = (factor: number) => () => view && move((c) => zoomAt(c, view, factor, view.width / 2, view.height / 2));
  const toScreen = (px: number, py: number) =>
    view ? { left: (px - camera.cx) * camera.scale + view.width / 2, top: (py - camera.cy) * camera.scale + view.height / 2 } : {};
  const ready = view && camera.scale > 0;

  return (
    <PixelBox style={styles.frame} contentStyle={{ height }}>
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas} onLayout={onLayout} collapsable={false} accessibilityLabel={`${site.areas[area].name}地图`}>
          {!ready ? null : area === 'park' ? (
            <>
              <Svg width={view.width} height={view.height} viewBox={viewBoxOf(camera, view)}>
                <Rect x={0} y={0} width={480} height={320} fill={theme.floor} />
                <Path d="M104 57H397V249H104Z" fill="#D3E6D0" stroke={theme.ink} strokeWidth={2} />
                <Path d="M264 127H384L369 211L324 235H277L300 205L271 189Z" fill={theme.yellow} stroke={theme.ink} strokeWidth={3} />
                <Rect x={110} y={99} width={92} height={105} fill={theme.sunken} stroke={theme.ink} strokeWidth={1} />
              </Svg>
              <Txt style={[styles.pin, toScreen(12, 12)]}>防灾公园 · 位置示意(非比例)</Txt>
              {PARK_LABELS.map(([px, py, label]) => (
                <Txt key={label} style={[styles.pin, toScreen(px - 6, py - 14)]}>{label}</Txt>
              ))}
            </>
          ) : failed ? (
            <Txt style={styles.offline}>官方区域图还没缓存到本机。联网打开一次,或在「资料」页预下载。</Txt>
          ) : (
            <Image
              source={site.areaLinks.guide}
              cachePolicy="disk"
              contentFit="fill"
              onError={() => setFailed(true)}
              style={{ position: 'absolute', ...toScreen(0, 0), width: POSTER.width * camera.scale, height: POSTER.height * camera.scale }}
            />
          )}
        </View>
      </GestureDetector>
      <View style={styles.controls}>
        <IconButton icon="plus" label="放大" onPress={zoom(1.5)} />
        <IconButton icon="minus" label="缩小" onPress={zoom(1 / 1.5)} />
        <IconButton icon="full" label="看全图" onPress={() => move((c) => ({ ...c, scale: 0 }))} />
      </View>
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  frame: { marginHorizontal: 12, marginTop: 4 },
  canvas: { flex: 1, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  controls: { position: 'absolute', right: 6, bottom: 6, flexDirection: 'row', gap: 8 },
  offline: { padding: 24, textAlign: 'center', color: theme.sub },
  pin: { position: 'absolute', fontSize: size.small },
  info: { padding: 12, gap: 10 },
  title: { fontSize: size.large },
  sub: { color: theme.sub, fontSize: size.small },
  days: { flexDirection: 'row', gap: 6 },
  dayCell: { flex: 1, backgroundColor: theme.sunken, padding: 6, gap: 2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { color: theme.cos, fontSize: size.small },
});
