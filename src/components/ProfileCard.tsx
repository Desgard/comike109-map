import { Pressable, StyleSheet, View } from 'react-native';
import { portraitOf, type Profile } from '../lib/profiles';
import { size, theme } from '../theme';
import { useOpenProfile } from './CoserName';
import { PixelBox, Txt } from './pixel';
import { Portrait } from './Portrait';
import { CoserFavoriteButton } from './ui';

export function ProfileCard({ profile }: { profile: Profile }) {
  const open = useOpenProfile();
  return (
    <Pressable accessibilityRole="button" onPress={() => open(profile.key)} style={styles.wrap}>
      <PixelBox shadow contentStyle={styles.row}>
        <Portrait url={portraitOf(profile)?.photo} name={profile.name} />
        <View style={{ flex: 1, gap: 5 }}>
          <Txt style={{ fontSize: size.large }}>{profile.name}</Txt>
          <Txt style={styles.meta}>{profile.events.length ? `${profile.events.length} 项公开记录` : 'C109 待核实'}</Txt>
        </View>
        <CoserFavoriteButton coser={profile} />
      </PixelBox>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginLeft: 14, marginRight: 11, marginBottom: 7 },
  row: { flexDirection: 'row', gap: 10, padding: 8, alignItems: 'center' },
  meta: { color: theme.sub, fontSize: size.small },
});
