import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { isPerk, summarize, zoneName } from '../lib/model';
import type { Place } from '../lib/types';
import { theme, size } from '../theme';
import { PixelBox, Txt } from './pixel';
import { Thumb } from './RemoteImage';
import { BoothBadge, FavoriteButton, Tag } from './ui';
import { useI18n } from '../state/lang';

export const PlaceCard = memo(function PlaceCard({ place, day }: { place: Place; day: string }) {
  const router = useRouter();
  const s = summarize(place, day);
  const { t, label, placeName } = useI18n();
  const name = placeName(place);
  const sub = place.original && place.original !== name ? place.original : label(zoneName(place.hall));
  const thumbs = [...new Set(place.entries.filter((e) => !isPerk(e) && e.photo).map((e) => e.photo))].slice(0, 4);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
      style={styles.wrap}
    >
      {({ pressed }) => (
        <PixelBox shadow color={pressed ? theme.sunken : theme.card} contentStyle={styles.row}>
          <BoothBadge place={place} />
          <View style={styles.body}>
            <Txt style={styles.name} numberOfLines={2}>{name}</Txt>
            <Txt style={styles.sub} numberOfLines={1}>{sub}</Txt>
            <View style={styles.tags}>
              {s.cosers ? <Tag label={t.cosers(s.cosers)} color={theme.cos} /> : s.cos ? <Tag label={t.cosTba} color={theme.cos} /> : null}
              {s.free ? <Tag label={t.free} color={theme.free} /> : null}
              {s.photo ? <Tag label={t.groupPhoto} color={theme.photo} /> : null}
              {s.event ? <Tag label={t.eventBonus} color={theme.event} /> : null}
            </View>
            {thumbs.length ? (
              <View style={styles.thumbs}>
                {thumbs.map((url) => <Thumb key={url} url={url} style={styles.thumb} />)}
              </View>
            ) : null}
          </View>
          <FavoriteButton id={place.id} />
        </PixelBox>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  row: { flexDirection: 'row', gap: 10, padding: 8, alignItems: 'flex-start' },
  body: { flex: 1, gap: 5 },
  name: { fontSize: size.large, lineHeight: 24 },
  sub: { color: theme.sub, fontSize: size.small },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  thumbs: { flexDirection: 'row', gap: 5, marginTop: 2 },
  thumb: { width: 44, height: 44 },
});
