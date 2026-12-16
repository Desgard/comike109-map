import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { PlaceCard } from '../../components/PlaceCard';
import { ProfileCard } from '../../components/ProfileCard';
import { AgendaCalendarButton } from '../../components/AgendaCalendarButton';
import { Icon } from '../../components/pixel';
import { Button, Card, Chips, CoserFavoriteButton, DayPicker, Empty, Tag } from '../../components/ui';
import { type AgendaFilter, agendaGroups, savedSessionList } from '../../lib/agenda';
import { activeOn, isActiveState, zoneName } from '../../lib/model';
import { publishedOrder } from '../../lib/notes';
import { parseSpaceId } from '../../lib/lookup';
import { displayPerson, profileIndex } from '../../lib/profiles';
import type { EventRecord, Place } from '../../lib/types';
import { useAgendaPrefs } from '../../state/agendaPrefs';
import { useData } from '../../state/data';
import { useFavorites } from '../../state/favorites';
import { hallColor, size, theme } from '../../theme';
import { useI18n } from '../../state/lang';

export default function FavoritesScreen() {
  return <Sides><FavoritesContent /></Sides>;
}

function FavoritesContent() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { places } = useData();
  const { t, label, placeName } = useI18n();
  const { ids, cosers, sessions, toggleSession, pruneSessions } = useFavorites();
  useEffect(() => pruneSessions(places), [places, pruneSessions]);
  const profiles = profileIndex(places).all;
  const [day, setDay] = useState('29');
  const all = places.filter((p) => ids.has(p.id));
  // 摊位查询里收藏的同人桌位:按日列出,点开回到查询页对应位置
  const spaces = [...ids].map(parseSpaceId).filter((s): s is NonNullable<typeof s> => !!s && (!day || s.day === day)).sort((a, b) => a.day.localeCompare(b.day) || a.booth.localeCompare(b.booth, 'ja'));
  const hasSpaces = [...ids].some((id) => parseSpaceId(id));
  const list = all.filter((p) => p.entries.some((e) => activeOn(e, day)));
  const { filter, setFilter, hidden, hide, reveal } = useAgendaPrefs(places);
  const groups = agendaGroups({ places: all, cosers, profiles, day, filter, hidden, sessions, allPlaces: places });
  const savedSessions = savedSessionList(sessions, places);
  const hasAgendaSource = all.length > 0 || cosers.length > 0 || savedSessions.length > 0;
  // 收藏的展台和 Coser 里,已公布出场顺序、但还没有具体时段的
  const queue = new Map<string, { place: Place; group: string; rows: { e: EventRecord; rank: number }[] }>();
  if (day) {
    const seen = new Set<string>();
    const rows = [...all.flatMap((p) => p.entries.map((e) => ({ place: p, e }))), ...cosers.flatMap((c) => profiles.get(c.key)?.events.map((a) => ({ place: a.place, e: a.event })) ?? [])];
    for (const { place, e } of rows) {
      if (seen.has(e.id) || !isActiveState(e) || e.slots.some((s) => s.startsWith(`${day} `))) continue;
      seen.add(e.id);
      for (const o of publishedOrder(e, day)) {
        const group = queue.get(`${place.id}|${o.group}`) ?? { place, group: o.group, rows: [] };
        group.rows.push({ e, rank: o.rank });
        queue.set(`${place.id}|${o.group}`, group);
      }
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <Txt style={styles.title}>{t.favoritesTitle}</Txt>
      {hasAgendaSource || hasSpaces ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <DayPicker day={day} onChange={setDay} />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {all.length || hasSpaces ? (
          <Button label={t.tour.entry} icon="map" color={theme.yellow} style={styles.tour} onPress={() => router.push({ pathname: '/tour', params: day ? { day } : {} })} />
        ) : null}
        {!all.length && !cosers.length && !hasSpaces && !savedSessions.length ? (
          <Empty text={t.favoritesEmpty} />
        ) : null}
        {hasAgendaSource ? (
          <>
            {groups.length || filter !== 'all' ? (
              <Card style={styles.agenda} contentStyle={{ gap: 12 }}>
                <Txt style={styles.sub}>{t.agendaTitle(day)}</Txt>
                <Chips<AgendaFilter>
                  value={filter}
                  onChange={setFilter}
                  options={[['all', t.agendaFilterAll], ['place', t.agendaFilterPlace], ['coser', t.agendaFilterCoser], ['session', t.agendaFilterSession]]}
                />
                {groups.length ? null : <Txt style={styles.sub}>{t.agendaFilterEmpty}</Txt>}
                {groups.map((g) => {
                  const eye = g.hidden ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={t.agendaReveal} hitSlop={8} onPress={() => reveal(g)} style={styles.eye}>
                      <Icon name="eye" size={24} color={theme.accent} />
                      <View style={styles.badge}><Txt style={styles.badgeText}>{g.hidden}</Txt></View>
                    </Pressable>
                  ) : null;
                  const header = g.conflict || !g.visible.length ? (
                    <View style={styles.groupHead}>
                      <Txt>{g.start}~{g.end}</Txt>
                      {g.conflict ? <Tag label={t.agendaConflict(g.entries.length, g.hidden)} color={theme.accent} /> : <Txt style={styles.sub}>{t.agendaAllHidden}</Txt>}
                      <View style={{ flex: 1 }} />
                      {eye}
                    </View>
                  ) : null;
                  return (
                    <View key={g.key} style={g.conflict ? styles.conflict : { gap: 8 }}>
                      {header}
                      {g.visible.map((i) => (
                        <View key={i.key} style={styles.slot}>
                          <Pressable style={styles.slotMain} onPress={() => router.push({ pathname: '/place/[id]', params: { id: i.place.id } })}>
                            <View style={{ width: 50, gap: 4 }}>
                              <Txt>{i.start}</Txt>
                              <Txt style={styles.sub}>~{i.end}</Txt>
                            </View>
                            <View style={[styles.rail, { backgroundColor: hallColor(i.place.hall) }]} />
                            <View style={{ flex: 1, gap: 4 }}>
                              <Txt numberOfLines={2}>{label(i.event.coser)}{i.sources.includes('coser') ? `(${t.followedCoser})` : ''}</Txt>
                              <Txt style={styles.sub} numberOfLines={3}>
                                {label(zoneName(i.place.hall))}{i.place.booth ? ` #${i.place.booth}` : ''} · {placeName(i.place)}{i.sources.includes('place') ? `(${t.followedPlace})` : ''}{i.sources.includes('session') ? `(${t.followedSession})` : ''}
                              </Txt>
                            </View>
                          </Pressable>
                          <View style={styles.actions}>
                            <AgendaCalendarButton event={i.event} place={i.place} slot={i.slot} />
                            <Pressable accessibilityRole="button" accessibilityLabel={t.agendaHide} hitSlop={8} onPress={() => hide(i.key)}>
                              <Icon name="eyeOff" size={24} color={theme.sub} />
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  );
                })}
              </Card>
            ) : null}
          </>
        ) : null}
        {savedSessions.length ? (
          <>
            <Txt style={styles.section}>▶ {t.savedSessionsTitle} · {savedSessions.length}</Txt>
            {savedSessions.map((s) => (
              <View key={s.key} style={styles.spaceRow}>
                <Pressable style={{ flex: 1, gap: 4 }} accessibilityRole="button" onPress={() => router.push({ pathname: '/place/[id]', params: { id: s.place.id, day: s.day } })}>
                  <Txt numberOfLines={2}>{label(s.event.coser)}</Txt>
                  <Txt style={styles.sub} numberOfLines={2}>{placeName(s.place)} · 12/{s.day} {s.start}~{s.end}</Txt>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t.unfavoriteSession} hitSlop={8} onPress={() => toggleSession(s.key)}>
                  <Icon name="heartFill" size={24} color={theme.accent} />
                </Pressable>
              </View>
            ))}
          </>
        ) : null}
        {all.length ? (
          <>
            {queue.size ? (
              <Card style={styles.agenda} contentStyle={{ gap: 10 }}>
                <Txt style={styles.sub}>{t.orderQueueTitle}</Txt>
                {[...queue.values()].map((g) => (
                  <Pressable key={`${g.place.id}|${g.group}`} style={{ gap: 4 }} onPress={() => router.push({ pathname: '/place/[id]', params: { id: g.place.id, day } })}>
                    <Txt numberOfLines={2}>{placeName(g.place)} · {g.group}</Txt>
                    {g.rows.sort((a, b) => a.rank - b.rank).map(({ e, rank }) => (
                      <Txt key={e.id} style={styles.sub}>{t.orderRank(rank)} · {displayPerson(e.coser)}</Txt>
                    ))}
                  </Pressable>
                ))}
              </Card>
            ) : null}
            <Txt style={styles.section}>▶ {t.boothsSection} · {list.length}</Txt>
            {list.map((p) => <PlaceCard key={p.id} place={p} day={day} />)}
          </>
        ) : null}
        {spaces.length ? (
          <>
            <Txt style={styles.section}>▶ {t.favSpaces} · {spaces.length}</Txt>
            {spaces.map((s) => (
              <Pressable key={`${s.day}/${s.booth}`} accessibilityRole="button" style={styles.spaceRow} onPress={() => router.push({ pathname: '/lookup', params: { day: s.day, booth: s.booth } })}>
                <Txt style={{ flex: 1 }}>{t.favSpaceRow(s.day, s.booth)}</Txt>
                <Txt style={{ color: theme.accent }}>›</Txt>
              </Pressable>
            ))}
          </>
        ) : null}
        {cosers.length ? (
          <>
            <Txt style={styles.section}>▶ {t.coserSection} · {cosers.length}</Txt>
            {cosers.map((c) => {
              const profile = profiles.get(c.key);
              return profile ? (
                <ProfileCard key={c.key} profile={profile} />
              ) : (
                <Card key={c.key} style={styles.gone} contentStyle={styles.goneRow}>
                  <Txt style={{ flex: 1 }}>{t.goneCoser(c.name)}</Txt>
                  <CoserFavoriteButton coser={c} />
                </Card>
              );
            })}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tour: { marginLeft: 14, marginRight: 11, marginBottom: 10 },
  title: { fontSize: size.title, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10 },
  agenda: { marginLeft: 14, marginRight: 11, marginBottom: 6 },
  gone: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  goneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slot: { flexDirection: 'row', gap: 8, minHeight: 40, alignItems: 'flex-start' },
  slotMain: { flex: 1, flexDirection: 'row', gap: 10 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  conflict: { gap: 10, padding: 8, borderWidth: 2, borderColor: theme.accent, backgroundColor: theme.sunken },
  eye: { padding: 2 },
  badge: { position: 'absolute', right: -6, top: -6, minWidth: 16, height: 16, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.accent },
  badgeText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14 },
  rail: { width: 6, borderWidth: 1, borderColor: theme.ink },
  sub: { color: theme.sub, fontSize: size.small },
  spaceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginBottom: 6, padding: 10, backgroundColor: theme.card, borderWidth: 2, borderColor: theme.ink },
  section: { color: theme.sub, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
});
