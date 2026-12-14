// DAY2(12/30)同人摊位地图:西 1・2 / 南 1・2 / 东 1・2・3 / 东 7 的官方 PDF 底图,
// 可缩放、按摊号或 Coser 查找;只标本站已核实的记录。底图是联网加载后缓存的外站图片,没有放进安装包。
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { CIRCLE_HALLS, type CircleGroup, type CircleHall, circleGroups, circleMarkLabel } from '../lib/circle';
import { useLayout } from '../lib/layout';
import { type Box, type Camera, clampCamera, fitScale, type Size, zoomAt } from '../lib/mapGeometry';
import { profileKeyFor } from '../lib/profiles';
import { site } from '../lib/site';
import { useData } from '../state/data';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { useOpenProfile } from './CoserName';
import { Icon, PixelBox, PixelInput, Txt } from './pixel';
import { Card, Chips, IconButton, LinkButton, openUrl } from './ui';
import { displayPerson } from '../lib/profiles';

const OFFICIAL_PDF = 'https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf#page=5';
/** 放大到这个倍率(屏幕点 / 地图单位)才尝试写摊号 */
const LABEL_AT = 2.2;

export function CircleMap() {
  const { wide } = useLayout();
  const { data } = useData();
  const { t, label } = useI18n();
  const openProfile = useOpenProfile();
  const { places } = useData();
  const [hall, setHall] = useState<CircleHall>('west12');
  const [query, setQuery] = useState('');
  const [pin, setPin] = useState('');
  const groups = useMemo(() => circleGroups(data.events, hall, query), [data.events, hall, query]);
  const shown = groups.filter((g) => !pin || g.key === pin).flatMap((g) => g.rows.map((e) => [e, g] as const));
  shown.sort((a, b) => a[0].booth.localeCompare(b[0].booth, 'ja', { numeric: true }));
  const total = data.events.some((e) => e.hall === 'circle');

  return (
    <View style={{ flex: 1 }}>
      <Chips
        value={hall}
        options={CIRCLE_HALLS.map((h): [CircleHall, string] => [h, label(site.circleNames[h])])}
        onChange={(h) => {
          setHall(h);
          setPin('');
        }}
      />
      <View style={styles.searchRow}>
        <PixelBox style={{ flex: 1 }} contentStyle={styles.search}>
          <Icon name="search" size={18} color={theme.sub} />
          <PixelInput
            value={query}
            onChangeText={(q) => {
              setQuery(q);
              setPin('');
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
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View style={{ flex: wide ? 1 : 3 }}>
          <HallMap key={hall} hall={hall} groups={groups} pin={pin} onPin={setPin} />
        </View>
        <ScrollView style={wide ? { flexGrow: 0, width: 360 } : { flex: 2 }} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          <Txt style={styles.sub}>{t.circleNote}</Txt>
          <Txt style={styles.sub}>{shown.length ? t.circleShown(shown.length) : total ? t.circleNone : t.circleLoading}</Txt>
          {shown.map(([e, g]) => {
            const key = profileKeyFor(places, e);
            return (
              <Card key={e.id} contentStyle={{ gap: 4 }}>
                <Pressable disabled={!key} accessibilityRole={key ? 'link' : undefined} onPress={() => key && openProfile(key)}>
                  <Txt style={{ fontSize: size.large, color: key ? theme.accent : theme.ink }}>{displayPerson(e.coser)}{key ? ' ›' : ''}</Txt>
                </Pressable>
                <Txt>{e.booth}{e.brand ? ` · ${e.brand}` : ''}</Txt>
                <Txt style={styles.sub}>{g.spot.exact ? t.circleExact : t.circleAreaOnly}{/寄售|帮手|委託|委托|关联/.test(e.character) ? ` · ${e.character}` : ''}</Txt>
                {e.source ? <View style={styles.links}><LinkButton label={t.circleSource} url={e.source} /></View> : null}
              </Card>
            );
          })}
          <Pressable accessibilityRole="link" onPress={() => openUrl(OFFICIAL_PDF)}>
            <Txt style={[styles.sub, { color: theme.accent }]}>{t.circleOfficialPdf} ›</Txt>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}

function HallMap({ hall, groups, pin, onPin }: { hall: CircleHall; groups: CircleGroup[]; pin: string; onPin: (key: string) => void }) {
  const { t, label } = useI18n();
  const [url, left, top, right, bottom] = site.circleMaps[hall];
  const box: Box = useMemo(() => ({ x: left, y: top, w: right - left, h: bottom - top }), [left, top, right, bottom]);
  const [view, setView] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera>({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, scale: 0 });
  const [failed, setFailed] = useState(false);
  const move = (next: (c: Camera) => Camera) => view && setCamera((c) => clampCamera(next(c), box, view));
  useEffect(() => {
    if (view) setCamera((c) => clampCamera(c.scale ? c : { ...c, scale: fitScale(box, view) }, box, view));
  }, [view, box]);

  const toScreen = (px: number, py: number) =>
    view ? { left: (px - camera.cx) * camera.scale + view.width / 2, top: (py - camera.cy) * camera.scale + view.height / 2 } : { left: 0, top: 0 };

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

  // 放大后在方块旁写摊号,放不下的不显示
  const labels: { key: string; text: string; left: number; top: number; width: number }[] = [];
  if (ready && camera.scale >= LABEL_AT) {
    const taken: { left: number; top: number; width: number }[] = [];
    for (const g of [...groups].sort((a, z) => Number(z.key === pin) - Number(a.key === pin))) {
      const p = toScreen(g.spot.at[0], g.spot.at[1]);
      const text = circleMarkLabel(g);
      const width = Math.ceil([...text].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? size.small : size.small * 0.62), 0)) + 8;
      const l = p.left + 9;
      const tp = p.top - 10;
      if (l < 0 || l + width > view!.width || tp < 0 || tp > view!.height - 22) continue;
      if (taken.some((q) => l < q.left + q.width + 2 && l + width + 2 > q.left && Math.abs(tp - q.top) < 21)) continue;
      taken.push({ left: l, top: tp, width });
      labels.push({ key: g.key, text, left: l, top: tp, width });
    }
  }

  return (
    <PixelBox style={styles.frame} contentStyle={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas} onLayout={onLayout} collapsable={false} accessibilityLabel={t.circleMapAlt(label(site.circleNames[hall]))}>
          {!ready ? <Txt style={styles.offline}>{t.circleLoading}</Txt> : null}
          {ready && failed ? <Txt style={styles.offline}>{t.circleOffline}</Txt> : null}
          {ready && !failed ? (
            <Image
              source={url}
              cachePolicy="disk"
              contentFit="fill"
              onError={() => setFailed(true)}
              style={{ position: 'absolute', ...toScreen(left, top), width: box.w * camera.scale, height: box.h * camera.scale }}
            />
          ) : null}
          {ready
            ? groups.map((g) => {
                const p = toScreen(g.spot.at[0], g.spot.at[1]);
                const on = g.key === pin;
                return (
                  <View
                    key={g.key}
                    pointerEvents="none"
                    style={[styles.pin, { left: p.left - 6, top: p.top - 6, backgroundColor: on ? theme.yellow : g.spot.exact ? theme.accent : theme.other }]}
                  />
                );
              })
            : null}
          {labels.map((l) => (
            <View key={l.key} pointerEvents="none" style={[styles.label, { left: l.left, top: l.top, width: l.width }]}>
              <Txt style={styles.labelText} numberOfLines={1}>{l.text}</Txt>
            </View>
          ))}
        </View>
      </GestureDetector>
      <View style={styles.controls}>
        <IconButton icon="plus" label={t.zoomIn} onPress={zoom(1.5)} />
        <IconButton icon="minus" label={t.zoomOut} onPress={zoom(1 / 1.5)} />
        <IconButton icon="full" label={t.circleResetZoom} onPress={() => move((c) => ({ ...c, scale: 0 }))} />
      </View>
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  frame: { flex: 1, marginHorizontal: 12, marginTop: 2 },
  canvas: { flex: 1, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  controls: { position: 'absolute', right: 6, bottom: 6, flexDirection: 'row', gap: 8 },
  offline: { padding: 24, textAlign: 'center', color: theme.sub },
  pin: { position: 'absolute', width: 12, height: 12, borderWidth: 2, borderColor: theme.ink },
  label: { position: 'absolute', height: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.ink },
  labelText: { fontSize: size.small },
  list: { padding: 12, gap: 8 },
  sub: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
