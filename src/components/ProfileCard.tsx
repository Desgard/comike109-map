import { Pressable, StyleSheet, View } from 'react-native';
import { displayPerson, portraitOf, type Profile } from '../lib/profiles';
import { size, theme } from '../theme';
import { useOpenProfile } from './CoserName';
import { FollowerChip, NationalityTag } from './PersonInfo';
import { PixelBox, Txt } from './pixel';
import { Portrait } from './Portrait';
import { CoserFavoriteButton } from './ui';
import { useI18n } from '../state/lang';

export function ProfileCard({ profile, rank }: { profile: Profile; rank?: number }) {
  const open = useOpenProfile();
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" onPress={() => open(profile.key)} style={styles.wrap}>
      <PixelBox shadow contentStyle={styles.row}>
        <Portrait url={portraitOf(profile)?.photo} name={profile.name} />
        <View style={{ flex: 1, gap: 5 }}>
          <Txt style={{ fontSize: size.large }}>{displayPerson(profile.name)}</Txt>
          <Txt style={styles.meta}>{profile.events.length ? t.records(profile.events.length) : t.unverified}</Txt>
          <View style={styles.tags}>
            <NationalityTag profile={profile} />
            <FollowerChip profile={profile} />
            {rank ? <Txt style={styles.meta}>{t.popularityRank(rank)}</Txt> : null}
          </View>
        </View>
        <CoserFavoriteButton coser={profile} />
      </PixelBox>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  row: { flexDirection: 'row', gap: 10, padding: 8, alignItems: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  meta: { color: theme.sub, fontSize: size.small },
});
