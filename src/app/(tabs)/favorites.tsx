import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { PlaceCard } from '../../components/PlaceCard';
import { ProfileCard } from '../../components/ProfileCard';
import { Card, CoserFavoriteButton, DayPicker, Empty } from '../../components/ui';
import { activeOn, agenda, zoneName } from '../../lib/model';
import { profileIndex } from '../../lib/profiles';
import { useData } from '../../state/data';
import { useFavorites } from '../../state/favorites';
import { hallColor, size, theme } from '../../theme';

export default function FavoritesScreen() {
  return <Sides><FavoritesContent /></Sides>;
}

function FavoritesContent() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { places } = useData();
  const { ids, cosers } = useFavorites();
  const profiles = profileIndex(places).all;
  const [day, setDay] = useState('29');
  const all = places.filter((p) => ids.has(p.id));
  const list = all.filter((p) => p.entries.some((e) => activeOn(e, day)));
  const items = day ? agenda(all, day) : [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <Txt style={styles.title}>♥ 我的收藏</Txt>
      {all.length ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <DayPicker day={day} onChange={setDay} />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {!all.length && !cosers.length ? (
          <Empty text={'还没有收藏\n给展台或 Coser 点爱心\n收藏的展台会排出当天时间表'} />
        ) : null}
        {all.length ? (
          <>
            {items.length ? (
              <Card style={styles.agenda} contentStyle={{ gap: 12 }}>
                <Txt style={styles.sub}>12/{day} 已公布时段(日本时间)</Txt>
                {items.map((i) => (
                  <Pressable key={i.key} style={styles.slot} onPress={() => router.push({ pathname: '/place/[id]', params: { id: i.place.id } })}>
                    <View style={{ width: 50, gap: 4 }}>
                      <Txt>{i.start}</Txt>
                      <Txt style={styles.sub}>~{i.end}</Txt>
                    </View>
                    <View style={[styles.rail, { backgroundColor: hallColor(i.place.hall) }]} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt numberOfLines={2}>{i.title}</Txt>
                      <Txt style={styles.sub} numberOfLines={1}>
                        {zoneName(i.place.hall)}{i.place.booth ? ` #${i.place.booth}` : ''} · {i.place.name}
                      </Txt>
                    </View>
                  </Pressable>
                ))}
              </Card>
            ) : null}
            <Txt style={styles.section}>▶ 展台 · {list.length}</Txt>
            {list.map((p) => <PlaceCard key={p.id} place={p} day={day} />)}
          </>
        ) : null}
        {cosers.length ? (
          <>
            <Txt style={styles.section}>▶ Coser · {cosers.length}</Txt>
            {cosers.map((c) => {
              const profile = profiles.get(c.key);
              return profile ? (
                <ProfileCard key={c.key} profile={profile} />
              ) : (
                <Card key={c.key} style={styles.gone} contentStyle={styles.goneRow}>
                  <Txt style={{ flex: 1 }}>{c.name}(资料暂未显示)</Txt>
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
  title: { fontSize: size.title, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10 },
  agenda: { marginLeft: 14, marginRight: 11, marginBottom: 6 },
  gone: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  goneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slot: { flexDirection: 'row', gap: 10, minHeight: 40 },
  rail: { width: 6, borderWidth: 1, borderColor: theme.ink },
  sub: { color: theme.sub, fontSize: size.small },
  section: { color: theme.sub, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
});
