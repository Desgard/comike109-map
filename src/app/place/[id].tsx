import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddToCalendar } from '../../components/AddToCalendar';
import { BoothPresence } from '../../components/BoothPresence';
import { CoserName } from '../../components/CoserName';
import { Icon, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { Photo } from '../../components/RemoteImage';
import { BoothBadge, Button, Card, CoserFavoriteButton, DayPicker, Empty, FavoriteButton, IconButton, LinkButton, Segmented, SessionFavorites, Tag } from '../../components/ui';
import { CircleMenu } from '../../components/CircleMenu';
import { GoodsSection } from '../../components/GoodsSection';
import { eventProductPicture, goodsFor, withoutShownGoods } from '../../lib/goods';
import { activeOn, isActiveState, isCatalog, isPerk, isPin, isProgram, perkKind, zoneName } from '../../lib/model';
import { eventImageSource, placeImageSource } from '../../lib/imageSource';
import { visibleNotes } from '../../lib/notes';
import { profileOfEvent } from '../../lib/profiles';
import { sortPeople } from '../../lib/search';
import { site } from '../../lib/site';
import type { EventRecord, Place } from '../../lib/types';
import { useData } from '../../state/data';
import { useFilters } from '../../state/filters';
import { size, theme } from '../../theme';
import { useI18n } from '../../state/lang';

type TabKey = 'cos' | 'free' | 'event' | 'photo';

export default function PlaceScreen() {
  return <Sides edges={['left', 'right']}><PlaceContent /></Sides>;
}

function PlaceContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; tab?: TabKey; day?: string }>();
  const { places, goods } = useData();
  const { filters } = useFilters();
  const { t, label, placeName } = useI18n();
  const tabs: [TabKey, string][] = [['cos', 'COS'], ['free', t.free], ['event', t.event], ['photo', t.groupPhoto]];
  const emptyText: Record<TabKey, string> = { cos: t.emptyCos, free: t.emptyFree, event: t.emptyEvent, photo: t.emptyPhoto };
  const [day, setDay] = useState(params.day ?? filters.day);
  const [picked, setPicked] = useState<TabKey | undefined>(params.tab);
  const place = places.find((p) => p.id === params.id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const bar = (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
      <IconButton icon="back" label={t.back} onPress={back} />
      <Txt style={styles.barTitle}>{t.boothTitle}</Txt>
      {place ? <FavoriteButton id={place.id} size={32} /> : null}
    </View>
  );

  if (!place)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {bar}
        <Empty text={t.boothGone} />
      </View>
    );

  const live = place.entries.filter((e) => !isPin(e) && activeOn(e, day));
  const cos = live.filter((e) => !isPerk(e) && !isCatalog(e));
  const shownGoods = place ? goodsFor(place, goods, day) : [];
  const perks = withoutShownGoods(live.filter(isPerk), shownGoods, day);
  const buckets: Record<TabKey, EventRecord[]> = {
    cos,
    free: perks.filter((e) => perkKind(e) === 'free'),
    event: perks.filter((e) => perkKind(e) === 'event'),
    photo: perks.filter((e) => perkKind(e) === 'photo'),
  };
  const wanted: TabKey | undefined =
    filters.content === 'instant' ? 'photo' : filters.content === 'purchase' ? 'event' : filters.content || undefined;
  const tab = picked ?? wanted ?? tabs.find(([k]) => buckets[k].length)?.[0] ?? 'cos';
  const corp = place.kind === 'corp';
  const catalog = place.entries.find(isCatalog);
  const name = placeName(place);
  const onMap = corp && !!site.officialPositions[place.booth];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {bar}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.head}>
          <BoothBadge place={place} large />
          <View style={{ flex: 1, gap: 6 }}>
            <Txt style={styles.sub}>{label(zoneName(place.hall))}{place.booth ? ` · #${place.booth}` : ''}</Txt>
            <Txt style={styles.title}>{name}</Txt>
            {place.original && place.original !== name ? <Txt style={styles.sub}>{place.original}</Txt> : null}
          </View>
        </View>

        <View style={styles.actions}>
          {onMap ? (
            <Button
              label={t.showOnMap}
              icon="pin"
              color={theme.pink}
              style={{ flex: 1 }}
              onPress={() => router.dismissTo({ pathname: '/map', params: { focus: place.booth, at: String(Date.now()) } })}
            />
          ) : null}
          <Button
            label={t.navTakeMe}
            icon="compass"
            color={theme.yellow}
            style={{ flex: 1 }}
            onPress={() => router.dismissTo({ pathname: '/nav', params: { dest: place.id, at: String(Date.now()) } })}
          />
        </View>
        {catalog?.source ? <View style={styles.links}><LinkButton label={t.officialList} url={catalog.source} /></View> : null}

        <DayPicker day={day} onChange={setDay} />

        {shownGoods.length ? <GoodsSection goods={shownGoods} /> : null}

        {corp ? (
          <>
            <Segmented
              value={tab}
              onChange={setPicked}
              options={tabs.map(([value, text]) => {
                const n = buckets[value].filter(isActiveState).length;
                return { value, label: n ? `${text} ${n}` : text };
              })}
            />
            {!buckets[tab].length ? (
              <Empty text={emptyText[tab]} />
            ) : tab === 'cos' ? (
              <CosList place={place} rows={buckets.cos} day={day} />
            ) : (
              buckets[tab].map((e) => <PerkCard key={e.id} place={place} e={e} day={day} />)
            )}
          </>
        ) : cos.length ? (
          <CosList place={place} rows={cos} day={day} />
        ) : (
          <Empty text={t.noArrangement} />
        )}
      </ScrollView>
    </View>
  );
}

const isNew = (e: EventRecord) => !!e.updatedAt && Date.now() - Date.parse(e.updatedAt) < 48 * 3600_000;

function CosList({ place, rows, day }: { place: Place; rows: EventRecord[]; day: string }) {
  const { places } = useData();
  const { sort } = useFilters();
  const { t, label: fixed, roleName } = useI18n();
  const promos = new Map((site.icons[place.id] ?? []).map(([label, url]) => [url, label]));
  for (const e of rows) if (e.photo && /合图|宣传|阵容图|群像/.test(e.photoLabel)) promos.set(e.photo, e.photoLabel);
  return (
    <>
      {promos.size ? (
        <Card contentStyle={styles.gallery}>
          {[...promos].map(([url, caption]) => <Photo key={url} url={url} caption={fixed(caption)} source={placeImageSource(url, place.entries)} />)}
        </Card>
      ) : null}
      {sortPeople(rows, sort.cos).map((e) => {
        const person = !isProgram(e);
        const photo = e.photo && !promos.has(e.photo) ? e.photo : '';
        const profile = profileOfEvent(places, e);
        return (
          <Card key={e.id}>
            <View style={styles.entryHead}>
              {/* 名字和 NEW 在左侧换行,爱心固定在右端,长名字挤不掉 */}
              <View style={styles.entryName}>
                <View style={{ flexShrink: 1 }}>
                  <CoserName event={e} style={styles.coser} />
                </View>
                {isNew(e) && isActiveState(e) ? <Tag label="NEW" color={theme.free} /> : null}
              </View>
              {profile ? <CoserFavoriteButton coser={profile} style={styles.entryHeart} /> : null}
            </View>
            {person ? <Txt>{t.roleLine(roleName(e) || t.tba)}</Txt> : null}
            <Time e={e} day={day} />
            <BoothPresence event={e} day={day} />
            <SessionFavorites event={e} day={day} />
            <AddToCalendar event={e} place={place} day={day} />
            {visibleNotes(e) ? <Txt style={styles.notes}>{visibleNotes(e)}</Txt> : null}
            {place.kind === 'circle' ? <CircleMenu event={e} /> : null}
            {photo || e.characterImage ? (
              <View style={styles.gallery}>
                {photo ? <Photo url={photo} caption={e.photoLabel || t.officialPhoto} source={eventImageSource(photo, e)} /> : null}
                {e.characterImage ? <Photo url={e.characterImage} caption={e.characterImageLabel || t.officialRoleImage} source={eventImageSource(e.characterImage, e)} /> : null}
              </View>
            ) : null}
            <Links e={e} />
          </Card>
        );
      })}
    </>
  );
}

function PerkCard({ place, e, day }: { place: Place; e: EventRecord; day: string }) {
  const { t, label } = useI18n();
  const product = eventProductPicture(e);
  return (
    <Card>
      <View style={styles.entryHead}>
        <Tag label={label(e.character)} color={theme[perkKind(e)]} />
        {isNew(e) && isActiveState(e) ? <Tag label="NEW" color={theme.free} /> : null}
      </View>
      <Txt style={styles.coser}>{label(e.coser)}</Txt>
      <Time e={e} day={day} />
      <SessionFavorites event={e} day={day} />
      <AddToCalendar event={e} place={place} day={day} />
      {visibleNotes(e) ? <Txt style={styles.notes}>{visibleNotes(e)}</Txt> : null}
      {product ? (
        <View style={styles.gallery}>
          <Photo url={product[1]} caption={product[0] || t.goods.picture} source={e.source} />
        </View>
      ) : null}
      <Links e={e} />
    </Card>
  );
}

function Time({ e, day }: { e: EventRecord; day: string }) {
  const { t, timing } = useI18n();
  if (e.hall === 'pending') return null;
  return (
    <View style={styles.time}>
      <Icon name="clock" size={14} color={theme.cos} />
      <Txt style={styles.timeText}>{isActiveState(e) ? timing(e, day) : t.cancelled}</Txt>
    </View>
  );
}

function Links({ e }: { e: EventRecord }) {
  const { t } = useI18n();
  const links = [[t.linkSource, e.source], [t.linkProfile, e.profile], [t.linkReference, e.reference]].filter(([, url]) => url);
  return links.length ? (
    <View style={styles.links}>
      {links.map(([label, url]) => <LinkButton key={label} label={label} url={url} />)}
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  barTitle: { flex: 1, color: theme.sub },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  title: { fontSize: size.title, lineHeight: 31 },
  sub: { color: theme.sub, fontSize: size.small },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  entryName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  // 44pt 点按区,负边距让标题行不因此变高
  entryHeart: { width: 44, height: 44, marginVertical: -8, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  coser: { fontSize: size.large, lineHeight: 25 },
  notes: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  time: { flexDirection: 'row', gap: 6 },
  timeText: { color: theme.cos, fontSize: size.small, flex: 1, lineHeight: 20 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
