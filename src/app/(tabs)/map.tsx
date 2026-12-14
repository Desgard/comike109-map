import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoothSheet, SHEET_HALF } from '../../components/BoothSheet';
import { type BoothMark, FloorMap } from '../../components/FloorMap';
import { PhotoAreas } from '../../components/PhotoAreas';
import { Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { Chips, DayPicker, openUrl, Segmented } from '../../components/ui';
import { type Content, summarize } from '../../lib/model';
import { useLayout } from '../../lib/layout';
import { filterPlaces } from '../../lib/search';
import { type FloorKey, site } from '../../lib/site';
import { useData } from '../../state/data';
import { useFavorites } from '../../state/favorites';
import { useFilters } from '../../state/filters';
import { size, theme } from '../../theme';
import { useI18n } from '../../state/lang';

/** 宽屏时右侧展台面板的宽度 */
const SIDE_WIDTH = 390;

export default function MapScreen() {
  return <Sides><MapContent /></Sides>;
}

function MapContent() {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const { focus, at } = useLocalSearchParams<{ focus?: string; at?: string }>();
  const { places, data } = useData();
  const { ids } = useFavorites();
  const { t, label, placeName } = useI18n();
  const contents: [Content, string][] = [['', t.all], ['cos', 'COS'], ['free', t.free], ['photo', t.groupPhoto], ['event', t.event], ['purchase', t.bonus]];
  const { filters, setFilters } = useFilters();
  const [floor, setFloor] = useState<FloorKey>('w');
  const [areas, setAreas] = useState(false);
  const [selected, setSelected] = useState('');
  const [focusToken, setFocusToken] = useState('');

  useEffect(() => {
    const position = focus ? site.officialPositions[focus] : undefined;
    if (!focus || !position) return;
    setAreas(false);
    setFloor(position[0]);
    setSelected(focus);
    setFocusToken(`${focus}-${at}`);
  }, [focus, at]);

  const byBooth = useMemo(() => new Map(places.filter((p) => p.kind === 'corp' && p.booth).map((p) => [p.booth, p])), [places]);
  const marks = useMemo(() => {
    const hits = new Set(filterPlaces(places, filters).map((p) => p.id));
    const result = new Map<string, BoothMark>();
    for (const [num, p] of byBooth) {
      const s = summarize(p, filters.day);
      const color = !hits.has(p.id)
        ? undefined
        : filters.content === 'free' ? theme.free : filters.content === 'photo' ? theme.photo
        : s.cos ? theme.cos : s.free || s.photo || s.event ? theme.free : filters.content || filters.day || filters.query || filters.region ? theme.other : undefined;
      result.set(num, { name: placeName(p), color, favorite: ids.has(p.id) });
    }
    return result;
  }, [places, byBooth, filters, ids, placeName]);

  const place = byBooth.get(selected);
  const close = useCallback(() => setSelected(''), []);
  const count = [...byBooth.values()].filter((p) => marks.get(p.booth)?.color && site.officialPositions[p.booth]?.[0] === floor).length;

  const tabs = (
    <Segmented<FloorKey | 'areas'>
      value={areas ? 'areas' : floor}
      onChange={(v) => {
        setAreas(v === 'areas');
        if (v === 'areas') return setSelected('');
        setFloor(v);
        setFocusToken('');
      }}
      options={[...(['w', 's'] as const).map((f) => ({ value: f, label: label(site.floorDefs[f].label) })), { value: 'areas' as const, label: t.photoAreas }]}
    />
  );
  if (areas) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 4 }}>
        <View style={styles.bar}>{tabs}</View>
        <PhotoAreas />
      </View>
    );
  }

  // 弹窗打开时收起筛选栏,把屏幕让给地图和内容(弹窗里有自己的日期切换)
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 4 }}>
      {place ? null : (
        <>
          <View style={styles.bar}>
            {tabs}
            <DayPicker day={filters.day} onChange={(day) => setFilters({ day })} />
          </View>
          <Chips value={filters.content} options={contents} onChange={(content) => setFilters({ content })} />
          {filters.query.trim() || filters.region ? (
            // 搜索词和区域是在列表页选的,地图上看不到入口,这里要说明并能清掉
            <Pressable accessibilityRole="button" onPress={() => setFilters({ query: '', region: '' })} style={styles.filtering}>
              <Txt style={styles.small} numberOfLines={1}>
                {filters.query.trim() ? t.stillSearching(filters.query.trim()) : t.stillRegion} · <Txt style={[styles.small, { color: theme.accent }]}>{t.tapToClear}</Txt>
              </Txt>
            </Pressable>
          ) : null}
          <View style={styles.legend}>
            {([[theme.cos, 'COS'], [theme.free, t.legendFree]] as const).map(([color, text]) => (
              <View key={text} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Txt style={styles.small}>{text}</Txt>
              </View>
            ))}
            <Txt style={[styles.small, { marginLeft: 'auto' }]}>{t.marked(count)}</Txt>
          </View>
        </>
      )}
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <FloorMap floor={floor} marks={marks} selected={selected} focusToken={focusToken} covered={place && !wide ? SHEET_HALF : 0} onSelect={setSelected} />
        {place ? <BoothSheet key={place.id} place={place} initialDay={filters.day} onClose={close} side={wide ? SIDE_WIDTH : 0} /> : null}
      </View>
      {place ? null : (
        <Pressable
          onPress={() => openUrl(data.mapUrl ? data.mapUrl + (floor === 'w' ? '#page=10' : '#page=12') : 'https://www2.comiket.co.jp/info-a/C109/C109kigyou/')}
          style={styles.footnote}
        >
          <Txt style={[styles.small, { textAlign: 'center' }]}>{t.mapHint}<Txt style={[styles.small, { color: theme.accent }]}>{t.officialPdf}</Txt></Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 14, gap: 6, paddingBottom: 6 },
  legend: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 6, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 10, height: 10, borderWidth: 1, borderColor: theme.ink },
  small: { color: theme.sub, fontSize: size.small },
  filtering: { marginHorizontal: 14, marginTop: 6, padding: 7, backgroundColor: theme.card, borderWidth: 2, borderColor: theme.ink },
  footnote: { paddingHorizontal: 12, paddingVertical: 7 },
});
