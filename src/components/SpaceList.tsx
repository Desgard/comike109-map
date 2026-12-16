// 首页「摊位」:全馆同人桌位列表(不放地图),数据与摊位查询页共用,收藏也是同一份 space/日期/桌位码。
import { useRouter } from 'expo-router';
import { memo, type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import type { CircleLink } from '../lib/cosers';
import { CIRCLE_HALLS, circlePage, loadDirectory, loadLookup, searchDays } from '../lib/lookup';
import { displayPerson } from '../lib/profiles';
import { filterSpaceRows, searchSpaceDays, type SpaceRow, spaceRows } from '../lib/spaceList';
import type { Place } from '../lib/types';
import { useData } from '../state/data';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Icon, PixelBox, PixelInput, Txt } from './pixel';
import { Chips, Empty, FavoriteButton, LinkButton, Tag } from './ui';

const DEBOUNCE_MS = 250;

// 按日缓存整理好的行:切走再切回来不重算;展台或名录数据换了才作废
let cache: { places: Place[]; circles: CircleLink[]; links: Map<number, CircleLink>; days: Map<string, SpaceRow[]> } | undefined;
function cacheFor(places: Place[], circles: CircleLink[]) {
  if (cache?.places !== places || cache.circles !== circles) cache = { places, circles, links: new Map(circles.map((c) => [c[0], c])), days: new Map() };
  return cache;
}
function rowsFor(places: Place[], circles: CircleLink[], day: string) {
  const c = cacheFor(places, circles);
  let rows = c.days.get(day);
  if (!rows) c.days.set(day, (rows = spaceRows(loadLookup().cells, loadDirectory(day), places, c.links, day)));
  return rows;
}

export function SpaceList({ day, banner }: { day: string; banner?: ReactElement }) {
  const { places, circles, refreshing, refresh } = useData();
  const { t } = useI18n();
  const [hall, setHall] = useState('');
  const [verified, setVerified] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [pulling, setPulling] = useState(false);
  const [rows, setRows] = useState<SpaceRow[] | null>(null);
  const [scope, setScope] = useState<'day' | 'all'>('day');
  const [dayRows, setDayRows] = useState<{ day: string; places: Place[]; circles: CircleLink[]; rows: SpaceRow[][] } | null>(null);
  const across = scope === 'all' && !!query.trim();
  const list = useRef<FlatList<SpaceRow>>(null);

  useEffect(() => {
    if (!text) return setQuery('');
    const id = setTimeout(() => setQuery(text), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);
  // 名录很大:先把页面画出来,下一拍再解析
  useEffect(() => {
    const id = setTimeout(() => setRows(rowsFor(places, circles, day)), 30);
    return () => clearTimeout(id);
  }, [places, circles, day]);
  const ready = rows && (!rows.length || rows[0].day === day) ? rows : null;
  // 三天搜索要用到另外两天的名录:用到才解析,一拍只整理一天,中间让界面喘口气
  useEffect(() => {
    if (!across) return;
    const days = searchDays(day);
    const done: SpaceRow[][] = [];
    let id: ReturnType<typeof setTimeout>;
    const step = () => {
      done.push(rowsFor(places, circles, days[done.length]));
      if (done.length === days.length) setDayRows({ day, places, circles, rows: done });
      else id = setTimeout(step, 30);
    };
    id = setTimeout(step, 30);
    return () => clearTimeout(id);
  }, [across, places, circles, day]);
  const allReady = dayRows && dayRows.day === day && dayRows.places === places && dayRows.circles === circles ? dayRows.rows : null;
  const loaded = across ? !!allReady : !!ready;
  const visible = useMemo(() => {
    const f = { hall, verified, query };
    if (across) return allReady ? searchSpaceDays(allReady, f) : [];
    return ready ? filterSpaceRows(ready, f) : [];
  }, [across, allReady, ready, hall, verified, query]);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [day, hall, verified, query, across]);

  const links = cacheFor(places, circles).links;
  const renderItem = useCallback(({ item }: { item: SpaceRow }) => <Row space={item} links={links} across={across} />, [links, across]);

  return (
    <>
      <View style={styles.filters}>
        <PixelBox style={styles.pad} contentStyle={styles.search}>
          <Icon name="search" size={18} color={theme.sub} />
          <PixelInput value={text} onChangeText={setText} placeholder={t.spaces.search} returnKeyType="search" autoCorrect={false} autoCapitalize="none" style={styles.input} />
          {text ? (
            <Pressable hitSlop={12} accessibilityLabel={t.clearSearch} onPress={() => setText('')}>
              <Icon name="close" size={22} color={theme.sub} />
            </Pressable>
          ) : null}
        </PixelBox>
        {text ? <Chips<'day' | 'all'> value={scope} options={[['day', t.searchScopeDay(day)], ['all', t.searchScopeAll]]} onChange={setScope} /> : null}
      </View>
      <FlatList
        ref={list}
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: 24 }}
        // 与其他分段一样:筛选标签随列表滚走
        ListHeaderComponent={
          <View style={{ gap: 6, paddingTop: 4, paddingBottom: 8 }}>
            {banner}
            <Chips value={hall} options={[['', t.spaces.allHalls], ...CIRCLE_HALLS.map((h): [string, string] => [h, t.hallNames[h]])]} onChange={setHall} />
            <Chips value={verified ? 'yes' : ''} options={[['', t.allTypes], ['yes', t.spaces.verifiedOnly]]} onChange={(v) => setVerified(!!v)} />
            {loaded ? <Txt style={styles.note}>{across ? t.spacesCountAll(visible.length) : t.spacesCount(visible.length)}</Txt> : null}
          </View>
        }
        ListEmptyComponent={loaded ? <Empty text={t.spaces.empty} /> : <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />}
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
      />
    </>
  );
}

const Row = memo(function Row({ space, links, across }: { space: SpaceRow; links: ReadonlyMap<number, CircleLink>; across: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const open = () => router.push({ pathname: '/lookup', params: { day: space.day, booth: space.booth } });
  return (
    <View style={styles.wrap}>
      <PixelBox shadow contentStyle={styles.card}>
        <View style={styles.head}>
          <Pressable accessibilityRole="button" style={styles.where} onPress={open}>
            <Txt style={styles.booth}>{space.booth}</Txt>
            {across ? <Tag label={`12/${space.day} ${t.weekday[space.day]}`} color={theme.other} /> : null}
            <Txt style={styles.sub}>{t.hallNames[space.hall]}{across ? '' : ` · 12/${space.day}`}</Txt>
          </Pressable>
          <FavoriteButton id={space.id} size={28} />
        </View>
        {space.circles.map((c) => {
          const link = links.get(c.id);
          return (
            <View key={`${c.id}${c.suffix}`} style={styles.circle}>
              <Pressable accessibilityRole="button" onPress={open} style={{ gap: 2 }}>
                <Txt>{c.suffix ? `${c.suffix} · ` : ''}{c.brand}</Txt>
                <Txt style={styles.sub}>{[c.author, c.genre].filter(Boolean).join(' · ')}</Txt>
              </Pressable>
              {link && link[2] & 1 ? <Txt style={styles.related}>{t.spaceCoserRelated}</Txt> : null}
              <View style={styles.links}>
                <LinkButton label={t.circleProfile} url={circlePage(c.id)} />
                {link?.[1] ? <LinkButton label={`@${link[1]}`} url={`https://x.com/${link[1]}`} /> : null}
                {link?.slice(3).map((url) => <LinkButton key={url} label={t.spaceMenu} url={String(url)} />)}
              </View>
            </View>
          );
        })}
        {space.places.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" style={styles.verified} onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id, day: space.day } })}>
            <View style={styles.verifiedHead}>
              <Tag label={t.verifiedHere} color={theme.cos} />
              <Txt style={{ flex: 1 }} numberOfLines={1}>{p.name}</Txt>
            </View>
            {space.cosers.length ? <Txt style={styles.sub}>{space.cosers.map(displayPerson).join(t.sep)}</Txt> : null}
            <Txt style={{ color: theme.accent, fontSize: size.small }}>{t.openPlaceCard} ›</Txt>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" hitSlop={6} onPress={open}>
          <Txt style={styles.detail}>{t.spaceDetail}</Txt>
        </Pressable>
      </PixelBox>
    </View>
  );
});

const styles = StyleSheet.create({
  pad: { marginHorizontal: 14 },
  filters: { gap: 6, paddingBottom: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  input: { flex: 1, padding: 0 },
  note: { color: theme.sub, fontSize: size.small, paddingHorizontal: 16 },
  wrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  card: { padding: 8, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  where: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  booth: { fontSize: size.large, color: theme.accent },
  sub: { color: theme.sub, fontSize: size.small },
  circle: { gap: 5, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: theme.sunken },
  related: { color: theme.cos, fontSize: size.small },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  verified: { gap: 4, padding: 6, borderWidth: 2, borderColor: theme.sunken, backgroundColor: theme.bg },
  verifiedHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detail: { color: theme.accent, fontSize: size.small, textAlign: 'right' },
});
