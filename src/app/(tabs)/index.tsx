import { useRouter } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Mascot, PixelBox, PixelInput, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { PlaceCard } from '../../components/PlaceCard';
import { Thumb } from '../../components/RemoteImage';
import { Chips, DayPicker, Empty, Segmented, Tag } from '../../components/ui';
import { type Content, type CoserRow, coserRows, filterPlaces, type Region, zoneName } from '../../lib/model';
import type { Place } from '../../lib/types';
import { formatJst, useData } from '../../state/data';
import { useFilters } from '../../state/filters';
import { hallColor, size, theme } from '../../theme';

const regions: [Region, string][] = [['', '全部馆'], ['west', '西馆'], ['south', '南馆'], ['other', '摄影区/同人']];
const contents: [Content, string][] = [['', '全部类型'], ['cos', 'COS 出演'], ['free', '无料'], ['photo', '合照'], ['instant', '拍立得'], ['event', '现场活动'], ['purchase', '购买特典']];

type Item = Place | CoserRow;

export default function ListScreen() {
  return <Sides><ListContent /></Sides>;
}

function ListContent() {
  const insets = useSafeAreaInsets();
  const { data, places, offline, refreshing, refresh } = useData();
  const { filters, setFilters } = useFilters();
  const [view, setView] = useState<'places' | 'cosers'>('places');
  const [pulling, setPulling] = useState(false);
  const query = useDeferredValue(filters.query);

  const visible = useMemo(() => filterPlaces(places, { ...filters, query }), [places, filters, query]);
  const rows = useMemo(() => {
    const all = coserRows(visible, filters.day);
    const q = query.trim().toLocaleLowerCase();
    if (!q) return all;
    const hit = all.filter((r) => [r.name, ...r.characters, r.place.name, r.place.booth].join(' ').toLocaleLowerCase().includes(q));
    return hit.length ? hit : all;
  }, [visible, filters.day, query]);

  const sections = useMemo(() => {
    const groups = new Map<string, Item[]>();
    const add = (title: string, item: Item) => (groups.get(title) ?? groups.set(title, []).get(title)!).push(item);
    if (view === 'places') for (const p of visible) add(zoneName(p.hall), p);
    else for (const r of rows) add(r.watched ? '重点关注' : '出演阵容', r);
    return [...groups].map(([title, items]) => ({ title, data: items }));
  }, [view, visible, rows]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Mascot width={46} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt style={styles.title} numberOfLines={1}>コ咪ケ109</Txt>
          <Txt style={styles.updated}>{offline ? '离线 ' : ''}更新 {formatJst(data.updated)}</Txt>
        </View>
        <Segmented
          style={{ width: 128 }}
          value={view}
          onChange={setView}
          options={[{ value: 'places', label: '展台' }, { value: 'cosers', label: '出演' }]}
        />
      </View>
      <View style={styles.filters}>
        <PixelBox style={styles.pad} contentStyle={styles.search}>
          <Icon name="search" size={18} color={theme.sub} />
          <PixelInput
            value={filters.query}
            onChangeText={(q) => setFilters({ query: q })}
            placeholder="搜企业/编号/Coser/角色"
            returnKeyType="search"
            autoCorrect={false}
            style={styles.input}
          />
          {filters.query ? (
            <Pressable hitSlop={12} accessibilityLabel="清除搜索" onPress={() => setFilters({ query: '' })}>
              <Icon name="close" size={22} color={theme.sub} />
            </Pressable>
          ) : null}
        </PixelBox>
        <View style={styles.pad}>
          <DayPicker day={filters.day} onChange={(day) => setFilters({ day })} />
        </View>
      </View>
      <SectionList<Item>
        sections={sections}
        keyExtractor={(item) => ('key' in item ? item.key : item.id)}
        keyboardDismissMode="on-drag"
        initialNumToRender={8}
        contentContainerStyle={{ paddingBottom: 24 }}
        // 馆/类型标签随列表滚走,给内容让出屏幕
        ListHeaderComponent={
          <View style={{ gap: 6, paddingTop: 4 }}>
            <Chips value={filters.region} options={regions} onChange={(region) => setFilters({ region })} />
            <Chips value={filters.content} options={contents} onChange={(content) => setFilters({ content })} />
          </View>
        }
        refreshControl={
          <RefreshControl
            colors={[theme.accent]}
            tintColor={theme.accent}
            refreshing={pulling && refreshing}
            onRefresh={() => {
              setPulling(true);
              refresh().finally(() => setPulling(false));
            }}
          />
        }
        renderSectionHeader={({ section }) => (
          <Txt style={styles.section}>▶ {section.title} · {section.data.length}</Txt>
        )}
        renderItem={({ item }) => ('key' in item ? <CoserCard row={item} /> : <PlaceCard place={item} day={filters.day} />)}
        ListEmptyComponent={<Empty text={'没有符合条件的结果\n换个日期或类型试试'} />}
      />
    </View>
  );
}

function CoserCard({ row }: { row: CoserRow }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/place/[id]', params: { id: row.place.id } })}
      style={styles.coserWrap}
    >
      <PixelBox shadow contentStyle={styles.coser}>
        {row.photo ? (
          <Thumb url={row.photo} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.initial]}>
            <Txt style={{ color: theme.sub, fontSize: size.title }}>{[...row.name][0]}</Txt>
          </View>
        )}
        <View style={{ flex: 1, gap: 5 }}>
          <Txt style={{ fontSize: size.large }}>{row.name}</Txt>
          <Txt style={styles.meta} numberOfLines={1}>{row.characters.join('、') || '角色待公布'}</Txt>
          <Txt style={[styles.meta, { color: hallColor(row.place.hall) }]} numberOfLines={1}>
            {zoneName(row.place.hall)}{row.place.booth ? ` #${row.place.booth}` : ''} · {row.place.name}
          </Txt>
          <Txt style={styles.meta} numberOfLines={2}>
            {row.slots.length ? row.slots.map((s) => '12/' + s).join(' · ') : row.dates.length ? row.dates.map((d) => '12/' + d).join('、') : '日期待公布'}
          </Txt>
        </View>
        {row.watched ? <Tag label="关注" color={theme.accent} /> : null}
      </PixelBox>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 8 },
  title: { fontSize: size.title },
  updated: { color: theme.sub, fontSize: size.small },
  pad: { marginHorizontal: 14 },
  filters: { gap: 6, paddingBottom: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  input: { flex: 1, padding: 0 },
  section: { color: theme.sub, backgroundColor: theme.bg, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  coserWrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  coser: { flexDirection: 'row', gap: 10, padding: 8, alignItems: 'center' },
  meta: { color: theme.sub, fontSize: size.small },
  avatar: { width: 66, height: 84 },
  initial: { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.sunken },
});
