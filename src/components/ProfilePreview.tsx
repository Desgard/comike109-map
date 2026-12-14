// 在地图的展位弹窗里直接展开的 Coser 资料:头像、国籍、粉丝数、公开账号和本届出演,不用跳页。
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { activeOn, isActiveState, zoneName } from '../lib/model';
import { accountHandle, accountsFor, displayPerson, portraitFor, type Profile } from '../lib/profiles';
import { size, theme } from '../theme';
import { FollowerChip, NationalityTag } from './PersonInfo';
import { Icon, PixelBox, Txt } from './pixel';
import { Portrait } from './Portrait';
import { Button, CoserFavoriteButton, LinkButton } from './ui';
import { useI18n } from '../state/lang';

export function ProfilePreview({ profile, day, onClose }: { profile: Profile; day: string; onClose: () => void }) {
  const router = useRouter();
  const { t, label, placeName, timing } = useI18n();
  const accounts = accountsFor(profile);
  const appearances = profile.events.filter((a) => isActiveState(a.event) && activeOn(a.event, day));
  return (
    <PixelBox color={theme.card} unit={2} contentStyle={styles.box}>
      <View style={styles.head}>
        <Portrait url={portraitFor(profile)?.url} name={profile.name} />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt style={{ fontSize: size.large }}>{displayPerson(profile.name)}</Txt>
          <View style={styles.tags}>
            <NationalityTag profile={profile} />
            <FollowerChip profile={profile} />
          </View>
        </View>
        <CoserFavoriteButton coser={profile} />
        <Pressable accessibilityRole="button" accessibilityLabel={t.previewClose} hitSlop={8} onPress={onClose}>
          <Icon name="close" size={24} />
        </Pressable>
      </View>
      {accounts.length ? (
        <View style={styles.links}>
          {accounts.map((a) => <LinkButton key={a.url} label={`${label(a.label)} ${accountHandle(a)}`.trim()} url={a.url} />)}
        </View>
      ) : (
        <Txt style={styles.sub}>{t.noAccounts}</Txt>
      )}
      {appearances.length ? (
        appearances.map(({ place, event: e }) => (
          <View key={e.id} style={{ gap: 2 }}>
            <Txt numberOfLines={1}>{placeName(place)}</Txt>
            <Txt style={styles.sub} numberOfLines={1}>
              {place.kind === 'circle' ? t.circleSpot(place.booth) : `${label(zoneName(place.hall))}${place.booth ? ` #${place.booth}` : ''}`}
            </Txt>
            <Txt style={styles.time}>{timing(e, day)}</Txt>
          </View>
        ))
      ) : (
        <Txt style={styles.sub}>{t.previewNoAppear}</Txt>
      )}
      <Button label={t.previewFull} color={theme.yellow} onPress={() => router.push({ pathname: '/coser/[key]', params: { key: profile.key } })} />
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  box: { padding: 8, gap: 8 },
  head: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sub: { color: theme.sub, fontSize: size.small },
  time: { color: theme.cos, fontSize: size.small, lineHeight: 20 },
});
