import { useRouter } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { Keyboard, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOpenProfile } from '../../components/CoserName';
import { CategoryMenu, DayMenu } from '../../components/HomeHeaderMenu';
import { Icon, Mascot, PixelBox, PixelInput, Txt } from '../../components/pixel';
import { Portrait } from '../../components/Portrait';
import { ProfileCard } from '../../components/ProfileCard';
import { Sides } from '../../components/Sides';
import { SpaceList } from '../../components/SpaceList';
import { PlaceCard } from '../../components/PlaceCard';
import { PickerModal } from '../../components/PickerModal';
import { Chips, CoserFavoriteButton, Empty } from '../../components/ui';
import { UpdateBanner } from '../../components/Update';
import { type Content, type Region, zoneName } from '../../lib/model';
import { type CastCard, type CastItem, castItems, groupByDate, groupCasts } from '../../lib/castCards';
import { circleBoothOptions, countryOptions, emptyRoster, filterRoster, hourBooths, hourLines, HOURS, type RosterFilter, type RosterKind, type RosterRow, type RosterSort, sortRoster, UNKNOWN_COUNTRY } from '../../lib/directory';
import { displayPerson, followerSummary, personMeta, portraitsFor, profileIndex, profileKeyFor } from '../../lib/profiles';
import { type BoothSort, type CosSort, filterPlaces, personKeys, placeKeys, sortBoothsByCosers, sortBy, suggest, type Suggestion } from '../../lib/search';
import { useLayout } from '../../lib/layout';
import { fold, rankSearch, searchTerms, splitAliases } from '../../lib/text';
import type { Place } from '../../lib/types';
import { formatJst, useData } from '../../state/data';
import { useFilters } from '../../state/filters';
import { hallColor, size, theme } from '../../theme';
import { useI18n } from '../../state/lang';


type View_ = 'places' | 'spaces' | 'cosers' | 'roster';
type Item = Place | CastCard | RosterRow;

export default function ListScreen() {
  return <Sides><ListContent /></Sides>;
}

function ListContent() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const openProfile = useOpenProfile();
  // 窄屏上标题行的两个按钮收窄,给标题让位
  const narrow = useLayout().width < 390;
  const { data, places, offline, refreshing, refresh } = useData();
  const { t, label } = useI18n();
  const regions: [Region, string][] = [['', t.allHalls], ['west', t.westHalls], ['south', t.southHalls], ['other', t.otherHalls]];
  const contents: [Content, string][] = [['', t.allTypes], ['cos', t.cosAppearance], ['free', t.free], ['photo', t.groupPhoto], ['instant', t.instantPhoto], ['event', t.liveEvent], ['purchase', t.purchaseBonus]];
  const boothSorts: [BoothSort, string][] = [['default', t.byHot], ['az', t.boothAz], ['kana', t.boothKana]];
  const cosSorts: [CosSort, string][] = [['followers', t.coserFollowers], ['az', t.coserAz], ['kana', t.coserKana]];
  const rosterSorts: [RosterSort, string][] = [['az', t.coserAz], ['kana', t.coserKana], ['popularity', t.sortPopularity]];
  const kinds: [RosterKind, string][] = [['', t.allTypes], ['corporate', t.rosterCorp], ['circle', t.rosterCircle]];
  const { filters, setFilters, sort, setSort } = useFilters();
  const [view, setView] = useState<View_>('places');
  const [pulling, setPulling] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const query = useDeferredValue(filters.query);

  const visible = useMemo(() => filterPlaces(places, { ...filters, query }), [places, filters, query]);
  // 出演:按 Coser 合并成一张卡。搜索/日期过滤的是条目,卡片按剩余条目重新聚合
  const rows = useMemo(() => {
    const index = profileIndex(places);
    const all = castItems(visible, filters.day, (e) => {
      const key = profileKeyFor(places, e);
      const profile = key ? index.all.get(key) : undefined;
      return key ? { key, name: profile?.name, photos: profile ? portraitsFor(profile).map((x) => x.url) : [] } : undefined;
    });
    const q = fold(query);
    let items = all;
    if (q) {
      const hit = all.filter((i) => {
        const [reading, aliases] = personMeta(i.coser);
        return rankSearch(q, searchTerms(i.coser, reading, splitAliases(aliases), [i.role, i.original], i.place.name, i.place.booth));
      });
      if (hit.length) items = hit;
    }
    const followers = (c: CastCard) => {
      const profile = c.profileKey ? index.all.get(c.profileKey) : undefined;
      return profile ? followerSummary(profile)?.count ?? 0 : 0;
    };
    return groupCasts(items, sort.cos, followers);
  }, [places, visible, filters.day, query, sort.cos]);
  const allProfiles = useMemo(() => [...profileIndex(places).all.values()], [places]);
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>(emptyRoster);
  const [pickBooth, setPickBooth] = useState(false);
  const boothOptions = useMemo(() => circleBoothOptions(allProfiles, filters.day), [allProfiles, filters.day]);
  // 换了日期后选中的摊位可能当天没有记录:当作没选
  const rosterBooth = boothOptions.some((o) => o.id === rosterFilter.booth) ? rosterFilter.booth : '';
  const countries = useMemo(() => countryOptions(allProfiles), [allProfiles]);
  const effective = useMemo<RosterFilter>(() => ({ ...rosterFilter, day: filters.day, booth: rosterBooth, query }), [rosterFilter, filters.day, rosterBooth, query]);
  const roster = useMemo(() => sortRoster(filterRoster(allProfiles, effective), sort.roster), [allProfiles, effective, sort.roster]);
  // 选了时段时,另列该时段有安排的企业摊位;有搜索/国籍/摊位筛选时只列所选人员的记录
  const hourList = useMemo(
    () => hourBooths(places, roster.map((r) => r.profile), effective, !!(query || effective.country || rosterBooth)),
    [places, roster, effective, query, rosterBooth],
  );
  const suggestions = useMemo(() => (suggesting ? suggest(places, query) : []), [suggesting, places, query]);

  const sections = useMemo(() => {
    const groups = new Map<string, Item[]>();
    const add = (title: string, item: Item) => (groups.get(title) ?? groups.set(title, []).get(title)!).push(item);
    if (view === 'roster') for (const r of roster) add(t.sectionRoster, r);
    else if (view === 'cosers') {
      for (const r of rows) add(t.sectionCast, r);
    } else if (sort.booth === 'default') for (const p of sortBoothsByCosers(visible, filters.day)) add(t.sectionHot, p);
    else {
      const title = t.sectionCorp(sort.booth);
      for (const p of sortBy(visible.filter((p) => p.kind === 'corp'), placeKeys, sort.booth)) add(title, p);
      for (const p of visible) if (p.kind !== 'corp') add(t.sectionOther, p);
    }
    return [...groups].map(([title, items]) => ({ title, data: items }));
  }, [view, visible, rows, roster, sort.booth, filters.day, t]);
  const rosterBoothLabel = boothOptions.find((o) => o.id === rosterBooth);

  const pick = (s: Suggestion) => {
    Keyboard.dismiss();
    setSuggesting(false);
    if (s.kind === 'coser') {
      const key = profileKeyFor(places, s.event ?? { coser: s.label });
      if (key) openProfile(key);
      return;
    }
    // 选中的角色当天不出演时,详情页改看三天
    const day = s.event && filters.day && !s.event.dates.includes(filters.day) ? '' : filters.day;
    router.push({ pathname: '/place/[id]', params: { id: s.place!.id, day, ...(s.event ? { tab: 'cos' } : {}) } });
  };

  const search = (q: string) => {
    setFilters({ query: q });
    setSuggesting(!!q);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Mascot width={40} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt style={styles.title} numberOfLines={1} adjustsFontSizeToFit>コ米ケ109</Txt>
          <Txt style={styles.updated} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{offline ? t.offlinePrefix : ''}{t.updated(formatJst(data.updated))}</Txt>
        </View>
        {/* 日期与大分类四个分段共用;摊位没有「三天」,未选日期时看 29 日 */}
        <DayMenu day={view === 'spaces' ? filters.day || '29' : filters.day} all={view !== 'spaces'} narrow={narrow} onChange={(day) => setFilters({ day })} />
        <CategoryMenu<View_>
          narrow={narrow}
          value={view}
          onChange={(next) => {
            Keyboard.dismiss();
            setSuggesting(false);
            setView(next);
          }}
          options={[{ value: 'places', label: t.viewBooths, icon: 'shop' }, { value: 'spaces', label: t.viewSpaces, icon: 'layers' }, { value: 'cosers', label: t.viewCast, icon: 'eye' }, { value: 'roster', label: t.viewRoster, icon: 'book' }]}
        />
      </View>
      {view === 'spaces' ? <SpaceList day={filters.day || '29'} banner={<UpdateBanner />} /> : (
      <>
      <View style={styles.filters}>
        <PixelBox style={styles.pad} contentStyle={styles.search}>
          <Icon name="search" size={18} color={theme.sub} />
          <PixelInput
            value={filters.query}
            onChangeText={search}
            onFocus={() => setSuggesting(!!filters.query)}
            onSubmitEditing={() => setSuggesting(false)}
            placeholder={view === 'roster' ? t.searchRoster : t.searchAll}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.input}
          />
          {filters.query ? (
            <Pressable hitSlop={12} accessibilityLabel={t.clearSearch} onPress={() => search('')}>
              <Icon name="close" size={22} color={theme.sub} />
            </Pressable>
          ) : null}
        </PixelBox>
      </View>
      <SectionList<Item>
        sections={sections}
        keyExtractor={(item) => ('profile' in item ? item.profile.key : 'items' in item ? item.key : item.id)}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        contentContainerStyle={{ paddingBottom: 24 }}
        // 联想、馆/类型/排序标签随列表滚走,给内容让出屏幕
        ListHeaderComponent={
          <View style={{ gap: 6, paddingTop: 4 }}>
            <UpdateBanner />
            {suggesting && query ? <Suggestions items={suggestions} onPick={pick} onClose={() => setSuggesting(false)} /> : null}
            {view === 'roster' ? (
              <>
                <Chips value={rosterFilter.kind} options={kinds} onChange={(kind) => setRosterFilter((f) => ({ ...f, kind, booth: '' }))} />
                {rosterFilter.kind !== 'corporate' ? (
                  <Pressable accessibilityRole="button" onPress={() => setPickBooth(true)} style={styles.pad}>
                    <PixelBox contentStyle={styles.boothPick}>
                      <Txt style={{ flex: 1 }} numberOfLines={1}>
                        {t.rosterBoothLabel}: {rosterBoothLabel ? `${rosterBoothLabel.place.booth} · ${rosterBoothLabel.people.map(displayPerson).join(t.sep)}` : t.rosterBoothAll}
                      </Txt>
                      <Icon name="down" size={16} color={theme.sub} />
                    </PixelBox>
                  </Pressable>
                ) : null}
                <Chips
                  value={rosterFilter.country}
                  options={[['', `${t.rosterCountryLabel} · ${t.rosterCountryAll}`], ...countries.map((c): [string, string] => [c, t.country(c)]), [UNKNOWN_COUNTRY, t.unknownCountry]]}
                  onChange={(country) => setRosterFilter((f) => ({ ...f, country }))}
                />
                <Chips
                  value={rosterFilter.hour}
                  options={[['', `${t.rosterHourLabel} · ${t.rosterHourAll}`], ...HOURS.map((h): [string, string] => [h, `${h}:00–${Number(h) + 1}:00`])]}
                  onChange={(hour) => setRosterFilter((f) => ({ ...f, hour }))}
                />
                {rosterFilter.hour ? <HourBooths list={hourList} status={t.hourStatus(filters.day, rosterFilter.hour, roster.length, hourList.length)} /> : null}
              </>
            ) : (
              <>
                <Chips value={filters.region} options={regions} onChange={(region) => setFilters({ region })} />
                <Chips value={filters.content} options={contents} onChange={(content) => setFilters({ content })} />
              </>
            )}
            {view === 'places' ? (
              <Chips value={sort.booth} options={boothSorts} onChange={(booth) => setSort({ booth })} />
            ) : view === 'roster' ? (
              <Chips value={sort.roster} options={rosterSorts} onChange={(next) => setSort({ roster: next })} />
            ) : (
              <Chips value={sort.cos} options={cosSorts} onChange={(cos) => setSort({ cos })} />
            )}
            {view === 'roster' ? (
              <Txt style={styles.note}>
                {[sort.roster === 'kana' ? t.kanaNote : '', sort.roster === 'popularity' ? t.popularityNote : '', t.nationalityNote, t.rosterCount(roster.length)].filter(Boolean).join('\n')}
              </Txt>
            ) : view === 'cosers' && sort.cos === 'kana' ? (
              <Txt style={styles.note}>{t.kanaNote}</Txt>
            ) : null}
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
        renderItem={({ item }) =>
          'profile' in item ? <ProfileCard profile={item.profile} rank={item.rank} lines={hourLines(item.profile, effective)} /> : 'items' in item ? <CoserCard card={item} day={filters.day} /> : <PlaceCard place={item} day={filters.day} />
        }
        ListEmptyComponent={<Empty text={view === 'roster' ? t.emptyRoster : t.emptyList} />}
      />
      </>
      )}
      <PickerModal
        visible={pickBooth}
        title={t.rosterBoothPick}
        value={rosterBooth}
        options={[{ value: '', label: t.rosterBoothAll }, ...boothOptions.map((o) => ({ value: o.id, label: o.place.booth, sub: o.people.map(displayPerson).join(t.sep) }))]}
        onPick={(booth) => {
          setRosterFilter((f) => ({ ...f, booth }));
          setPickBooth(false);
        }}
        onClose={() => setPickBooth(false)}
      />
    </View>
  );
}

function HourBooths({ list, status }: { list: ReturnType<typeof hourBooths>; status: string }) {
  const router = useRouter();
  const { t, label, placeName } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Txt style={styles.note}>{status}</Txt>
      <Txt style={styles.section}>▶ {t.hourBoothsTitle(list.length)}</Txt>
      {list.length ? null : <Txt style={styles.note}>{t.hourBoothsNone}</Txt>}
      {list.map(({ place, rows }) => (
        <Pressable key={place.id} accessibilityRole="button" style={styles.pad} onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}>
          <PixelBox shadow contentStyle={{ padding: 8, gap: 3 }}>
            <Txt style={{ fontSize: size.large }}>{placeName(place)}</Txt>
            <Txt style={[styles.meta, { color: hallColor(place.hall) }]}>{label(zoneName(place.hall))} #{place.booth}</Txt>
            {rows.map((r) => (
              <Txt key={`${r.label}|${r.coser}`} style={styles.meta}>{r.label} · {r.named ? displayPerson(r.coser) : r.coser}</Txt>
            ))}
          </PixelBox>
        </Pressable>
      ))}
    </View>
  );
}

function Suggestions({ items, onPick, onClose }: { items: Suggestion[]; onPick: (s: Suggestion) => void; onClose: () => void }) {
  const { t, label, placeName, roleName } = useI18n();
  const kinds = { booth: t.kindBooth, area: t.kindArea, coser: t.kindCoser, role: t.kindRole };
  const describe = (s: Suggestion): [string, string] => {
    const p = s.place;
    if (!p) return [s.kind === 'coser' ? displayPerson(s.label) : s.label, t.unconfirmed];
    const location = [label(zoneName(p.hall)), p.booth ? (p.kind === 'circle' ? p.booth : `#${p.booth}`) : ''].filter(Boolean).join(' · ');
    if (s.kind === 'booth' || s.kind === 'area') return [placeName(p), location];
    const brief = `${placeName(p)} · ${location}`;
    return s.kind === 'role' ? [roleName(s.event!), `${displayPerson(s.event!.coser)} · ${brief}`] : [s.kind === 'coser' ? displayPerson(s.label) : s.label, brief];
  };
  return (
    <PixelBox shadow style={styles.suggestions} contentStyle={{ paddingVertical: 2 }}>
      <View style={styles.suggestHead}>
        <Txt style={[styles.meta, { flex: 1 }]}>{items.length ? t.suggestions : t.noSuggestions}</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={t.closeSuggestions} hitSlop={10} onPress={onClose}>
          <Icon name="close" size={18} color={theme.sub} />
        </Pressable>
      </View>
      {items.map((s) => {
        const [name, meta] = describe(s);
        return (
        <Pressable key={s.key} accessibilityRole="button" style={({ pressed }) => [styles.suggestion, pressed && { backgroundColor: theme.sunken }]} onPress={() => onPick(s)}>
          <Txt style={styles.kind}>{kinds[s.kind]}</Txt>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt>{name}</Txt>
            <Txt style={styles.meta} numberOfLines={1}>{meta}</Txt>
          </View>
        </Pressable>
        );
      })}
    </PixelBox>
  );
}

const COLLAPSED = 3;

function CoserCard({ card, day }: { card: CastCard; day: string }) {
  const router = useRouter();
  const openProfile = useOpenProfile();
  const { t, lang, label, placeName } = useI18n();
  const [open, setOpen] = useState(false);
  const shown = open ? card.items : card.items.slice(0, COLLAPSED);
  const key = card.profileKey;
  const goPlace = (item: CastItem) => router.push({ pathname: '/place/[id]', params: { id: item.place.id, day } });
  return (
    <View style={styles.coserWrap}>
      <PixelBox shadow contentStyle={styles.coserBox}>
        <View style={styles.coser}>
          {/* 点头像或名字进资料页 */}
          <Pressable accessibilityRole="link" accessibilityLabel={t.profileOf(card.name)} onPress={() => key && openProfile(key)}>
            <Portrait urls={card.photos} />
          </Pressable>
          <Pressable accessibilityRole="link" hitSlop={6} style={{ flex: 1, alignSelf: 'center' }} onPress={() => key && openProfile(key)}>
            <Txt style={{ fontSize: size.large, color: theme.accent }}>{displayPerson(card.name)} ›</Txt>
          </Pressable>
          {key ? <CoserFavoriteButton coser={{ key, name: card.name }} /> : null}
        </View>
        {groupByDate(shown).map((g) => (
          <View key={g.date || 'tba'} style={{ gap: 4 }}>
            <Txt style={styles.dateHead}>▸ {g.date ? `12/${g.date}` : t.dateTba}</Txt>
            {g.items.map((item) => (
              <Pressable key={item.key} accessibilityRole="button" onPress={() => goPlace(item)} style={({ pressed }) => [styles.castItem, pressed && { backgroundColor: theme.sunken }]}>
                <Txt style={[styles.meta, { color: hallColor(item.place.hall) }]} numberOfLines={1}>
                  {label(zoneName(item.place.hall))}{item.place.booth ? ` #${item.place.booth}` : ''} · {placeName(item.place)}
                </Txt>
                <Txt style={styles.meta} numberOfLines={2}>
                  {(lang === 'zh' ? item.role : item.original) || t.roleTba}{item.times.length ? ` · ${item.times.join(' · ')}` : ''}
                </Txt>
              </Pressable>
            ))}
          </View>
        ))}
        {card.items.length > COLLAPSED ? (
          <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setOpen((o) => !o)} style={styles.more}>
            <Txt style={{ color: theme.accent, fontSize: size.small }}>{open ? `▲ ${t.castCollapse}` : `▼ ${t.castShowAll(card.items.length)}`}</Txt>
          </Pressable>
        ) : null}
      </PixelBox>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 6 },
  title: { fontSize: size.title },
  updated: { color: theme.sub, fontSize: size.small },
  pad: { marginHorizontal: 14 },
  filters: { gap: 6, paddingBottom: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  input: { flex: 1, padding: 0 },
  boothPick: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, minHeight: 36 },
  note: { color: theme.sub, fontSize: size.small, paddingHorizontal: 16 },
  suggestions: { marginLeft: 14, marginRight: 11 },
  suggestHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  suggestion: { flexDirection: 'row', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 2, borderTopColor: theme.sunken },
  kind: { color: theme.cos, fontSize: size.small, width: 56 },
  section: { color: theme.sub, backgroundColor: theme.bg, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  coserWrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  coserBox: { padding: 8, gap: 6 },
  coser: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  dateHead: { color: theme.cos, fontSize: size.small },
  castItem: { gap: 2, paddingVertical: 4, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: theme.sunken },
  more: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 10, borderWidth: 2, borderColor: theme.sunken },
  meta: { color: theme.sub, fontSize: size.small },
});
