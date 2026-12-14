import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CoserName } from '../../components/CoserName';
import { Icon, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { Photo } from '../../components/RemoteImage';
import { BoothBadge, Button, Card, DayPicker, Empty, FavoriteButton, IconButton, LinkButton, Segmented, Tag } from '../../components/ui';
import { activeOn, isActiveState, isCatalog, isPerk, isPin, isProgram, isWatched, perkKind, roleLabel, timing, zoneName } from '../../lib/model';
import { sortPeople } from '../../lib/search';
import { site } from '../../lib/site';
import type { EventRecord, Place } from '../../lib/types';
import { useData } from '../../state/data';
import { useFilters } from '../../state/filters';
import { size, theme } from '../../theme';

type TabKey = 'cos' | 'free' | 'event' | 'photo';
const tabs: [TabKey, string][] = [['cos', 'COS'], ['free', '无料'], ['event', '活动'], ['photo', '合照']];
const emptyText: Record<TabKey, string> = {
  cos: '所选日期暂无已公布的\nCOS 出演资料',
  free: '所选日期暂无已核实的无料\n购买特典请看「活动」',
  event: '所选日期暂无已核实的\n现场活动或购买特典',
  photo: '所选日期暂无已核实的观众合照\n有 Coser 出演不等于能合照',
};

export default function PlaceScreen() {
  return <Sides edges={['left', 'right']}><PlaceContent /></Sides>;
}

function PlaceContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; tab?: TabKey; day?: string }>();
  const { places } = useData();
  const { filters } = useFilters();
  const [day, setDay] = useState(params.day ?? filters.day);
  const [picked, setPicked] = useState<TabKey | undefined>(params.tab);
  const place = places.find((p) => p.id === params.id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const bar = (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
      <IconButton icon="back" label="返回" onPress={back} />
      <Txt style={styles.barTitle}>展台详情</Txt>
      {place ? <FavoriteButton id={place.id} size={32} /> : null}
    </View>
  );

  if (!place)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {bar}
        <Empty text="这个展台已不在最新资料里" />
      </View>
    );

  const live = place.entries.filter((e) => !isPin(e) && activeOn(e, day));
  const cos = live.filter((e) => !isPerk(e) && !isCatalog(e));
  const perks = live.filter(isPerk);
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
  const onMap = corp && !!site.officialPositions[place.booth];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {bar}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.head}>
          <BoothBadge place={place} large />
          <View style={{ flex: 1, gap: 6 }}>
            <Txt style={styles.sub}>{zoneName(place.hall)}{place.booth ? ` · #${place.booth}` : ''}</Txt>
            <Txt style={styles.title}>{place.name}</Txt>
            {place.original ? <Txt style={styles.sub}>{place.original}</Txt> : null}
          </View>
        </View>

        <View style={styles.actions}>
          {onMap ? (
            <Button
              label="在地图上查看"
              icon="pin"
              color={theme.pink}
              style={{ flex: 1 }}
              onPress={() => router.dismissTo({ pathname: '/map', params: { focus: place.booth, at: String(Date.now()) } })}
            />
          ) : null}
          {catalog?.source ? <LinkButton label="官方名录" url={catalog.source} /> : null}
        </View>

        <DayPicker day={day} onChange={setDay} />

        {corp ? (
          <>
            <Segmented
              value={tab}
              onChange={setPicked}
              options={tabs.map(([value, label]) => {
                const n = buckets[value].filter(isActiveState).length;
                return { value, label: n ? `${label} ${n}` : label };
              })}
            />
            {!buckets[tab].length ? (
              <Empty text={emptyText[tab]} />
            ) : tab === 'cos' ? (
              <CosList place={place} rows={buckets.cos} day={day} />
            ) : (
              buckets[tab].map((e) => <PerkCard key={e.id} e={e} day={day} />)
            )}
          </>
        ) : cos.length ? (
          <CosList place={place} rows={cos} day={day} />
        ) : (
          <Empty text="所选日期没有已公布的安排" />
        )}
      </ScrollView>
    </View>
  );
}

const isNew = (e: EventRecord) => !!e.updatedAt && Date.now() - Date.parse(e.updatedAt) < 48 * 3600_000;

function CosList({ place, rows, day }: { place: Place; rows: EventRecord[]; day: string }) {
  const { sort } = useFilters();
  const promos = new Map((site.icons[place.id] ?? []).map(([label, url]) => [url, label]));
  for (const e of rows) if (e.photo && /合图|宣传|阵容图|群像/.test(e.photoLabel)) promos.set(e.photo, e.photoLabel);
  return (
    <>
      {promos.size ? (
        <Card contentStyle={styles.gallery}>
          {[...promos].map(([url, label]) => <Photo key={url} url={url} caption={label} />)}
        </Card>
      ) : null}
      {sortPeople(rows, sort.cos).map((e) => {
        const person = !isProgram(e);
        const photo = e.photo && !promos.has(e.photo) ? e.photo : '';
        return (
          <Card key={e.id}>
            <View style={styles.entryHead}>
              <CoserName event={e} style={styles.coser} />
              {person && isWatched(e.coser) ? <Tag label="重点关注" color={theme.accent} /> : null}
              {isNew(e) && isActiveState(e) ? <Tag label="NEW" color={theme.free} /> : null}
            </View>
            {person ? <Txt>角色 · {roleLabel(e) || '待公布'}</Txt> : null}
            <Time e={e} day={day} />
            {e.notes ? <Txt style={styles.notes}>{e.notes}</Txt> : null}
            {photo || e.characterImage ? (
              <View style={styles.gallery}>
                {photo ? <Photo url={photo} caption={e.photoLabel || 'Coser 官方／本人公开照片'} /> : null}
                {e.characterImage ? <Photo url={e.characterImage} caption={e.characterImageLabel || '官方角色参考图'} /> : null}
              </View>
            ) : null}
            <Links e={e} />
          </Card>
        );
      })}
    </>
  );
}

function PerkCard({ e, day }: { e: EventRecord; day: string }) {
  return (
    <Card>
      <View style={styles.entryHead}>
        <Tag label={e.character} color={theme[perkKind(e)]} />
        {isNew(e) && isActiveState(e) ? <Tag label="NEW" color={theme.free} /> : null}
      </View>
      <Txt style={styles.coser}>{e.coser}</Txt>
      <Time e={e} day={day} />
      {e.notes ? <Txt style={styles.notes}>{e.notes}</Txt> : null}
      <Links e={e} />
    </Card>
  );
}

function Time({ e, day }: { e: EventRecord; day: string }) {
  if (e.hall === 'pending') return null;
  return (
    <View style={styles.time}>
      <Icon name="clock" size={14} color={theme.cos} />
      <Txt style={styles.timeText}>{isActiveState(e) ? timing(e, day) : '已取消'}</Txt>
    </View>
  );
}

function Links({ e }: { e: EventRecord }) {
  const links = [['原始公告', e.source], ['人物主页', e.profile], ['活动／角色参考', e.reference]].filter(([, url]) => url);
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
  coser: { fontSize: size.large, lineHeight: 25 },
  notes: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  time: { flexDirection: 'row', gap: 6 },
  timeText: { color: theme.cos, fontSize: size.small, flex: 1, lineHeight: 20 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
