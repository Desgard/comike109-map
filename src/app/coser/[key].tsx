import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddToCalendar } from '../../components/AddToCalendar';
import { BoothPresence } from '../../components/BoothPresence';
import { CircleMenu } from '../../components/CircleMenu';
import { FollowerChip, NationalityTag } from '../../components/PersonInfo';
import { Icon, Txt } from '../../components/pixel';
import { Photo } from '../../components/RemoteImage';
import { Sides } from '../../components/Sides';
import { Button, Card, CoserFavoriteButton, DayPicker, IconButton, LinkButton, Empty, SessionFavorites, Tag } from '../../components/ui';
import type { PersonBooth } from '../../lib/cosers';
import { circleCode } from '../../lib/lookup';
import { activeOn, isActiveState, zoneName } from '../../lib/model';
import { eventImageSource, portraitSource } from '../../lib/imageSource';
import { visibleNotes } from '../../lib/notes';
import { type Account, accountHandle, accountsFor, displayPerson, followerCount, formatFollowers, koreanName, nationalityOf, type Appearance, personMeta, type Profile, portraitsFor, profileIndex } from '../../lib/profiles';
import { splitAliases } from '../../lib/text';
import { useData } from '../../state/data';
import { size, theme } from '../../theme';
import { useI18n } from '../../state/lang';

export default function CoserScreen() {
  return <Sides edges={['left', 'right']}><CoserContent /></Sides>;
}

function CoserContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const { places } = useData();
  const { t } = useI18n();
  const [day, setDay] = useState('');
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const profile = profileIndex(places).all.get(key);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const bar = (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
      <IconButton icon="back" label={t.back} onPress={back} />
      <Txt style={styles.barTitle}>{t.coserTitle}</Txt>
    </View>
  );

  if (!profile)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {bar}
        <Empty text={t.coserGone} />
      </View>
    );

  const accounts = accountsFor(profile);
  const portrait = portraitsFor(profile).find((x) => !failedPhotos.includes(x.url));
  const alternate = koreanName(profile.name) ? undefined : splitAliases(personMeta(profile.name)[1])[0];
  const nationality = nationalityOf(profile);
  const visible = profile.events.filter((a) => activeOn(a.event, day));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {bar}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={{ gap: 6 }}>
          <View style={styles.name}>
            <Txt style={[styles.title, { flex: 1 }]}>{displayPerson(profile.name)}</Txt>
            <CoserFavoriteButton coser={profile} size={32} />
          </View>
          {alternate && alternate.toLowerCase() !== profile.name.toLowerCase() ? <Txt style={styles.sub}>{alternate}</Txt> : null}
          <View style={styles.tags}>
            {profile.events.some((a) => a.event.state === 'confirmed') ? (
              <Tag label={t.hasRecord} color={theme.cos} />
            ) : (
              <Tag label={t.noRecord} color={theme.sub} />
            )}
            <NationalityTag profile={profile} />
            <FollowerChip profile={profile} />
          </View>
          {nationality ? <LinkButton label={`${t.nationalitySource} · ${t.country(nationality.name)}`} url={nationality.source} /> : null}
        </View>

        {portrait ? (
          <Card contentStyle={styles.gallery}>
            <Photo key={portrait.url} url={portrait.url} caption={portrait.label} source={portraitSource(portrait.url, profile)} onFail={() => setFailedPhotos((f) => [...f, portrait.url])} />
          </Card>
        ) : null}

        <Accounts profile={profile} accounts={accounts} />

        {profile.booths?.length ? <Booths booths={profile.booths} /> : null}

        <Txt style={styles.heading}>{t.appearances}</Txt>
        {!profile.events.length ? (
          <Empty text={t.noAnnouncement} />
        ) : (
          <>
            <DayPicker day={day} onChange={setDay} />
            {visible.map((a) => <AppearanceCard key={a.event.id} item={a} day={day} />)}
            {!visible.length ? <Txt style={styles.sub}>{t.noneThisDay}</Txt> : null}
            {day && profile.events.some((a) => !a.event.dates.length) ? <Txt style={styles.sub}>{t.undatedNote}</Txt> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Accounts({ profile, accounts }: { profile: Profile; accounts: Account[] }) {
  const [open, setOpen] = useState(false);
  const { t, label: fixed } = useI18n();
  const sources = [...new Map(accounts.filter((a) => a.source).map((a) => [a.source, a.label]))];
  return (
    <Card>
      <Txt style={styles.heading}>{t.accounts}</Txt>
      {accounts.length ? (
        <>
          <View style={styles.links}>
            {accounts.map((a) => <LinkButton key={a.url} label={`${fixed(a.label)} ${accountHandle(a)}`.trim()} url={a.url} />)}
          </View>
          {accounts.filter((a) => a.label === 'X').map((a) => {
            const n = followerCount(profile, a);
            return n ? <Txt key={a.url} style={styles.sub}>{accountHandle(a)} · {t.xFollowers(formatFollowers(n), n < 0)}</Txt> : null;
          })}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} style={styles.toggle} onPress={() => setOpen(!open)}>
            <Txt style={styles.sub}>{t.accountSources}</Txt>
            <Icon name={open ? 'up' : 'down'} size={16} color={theme.sub} />
          </Pressable>
          {open ? (
            sources.length ? (
              <View style={styles.links}>
                {sources.map(([url, label]) => <LinkButton key={url} label={t.sourceOf(fixed(label))} url={url} />)}
              </View>
            ) : (
              <Txt style={styles.sub}>{t.fromHomepage}</Txt>
            )
          ) : null}
        </>
      ) : (
        <Txt style={styles.sub}>{t.noAccounts}</Txt>
      )}
    </Card>
  );
}

/** 按 X 账号关联到的同人摊位,每天每桌一行,点了去摊位查询里那一天的那一桌 */
function Booths({ booths }: { booths: PersonBooth[] }) {
  const router = useRouter();
  const { t } = useI18n();
  return (
    <Card>
      <Txt style={styles.heading}>{t.personBooths}</Txt>
      {booths.map(([day, code, hall, circle]) => {
        const where = [`12/${day}`, t.weekday[day], hall ? t.hallNames[hall] : '', code].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={`${day}/${code}`}
            accessibilityRole="link"
            accessibilityLabel={`${where} ${circle}`}
            style={({ pressed }) => [styles.booth, pressed && { backgroundColor: theme.sunken }]}
            onPress={() => router.push({ pathname: '/lookup', params: { day, booth: circleCode(code) } })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={{ color: theme.accent }}>{where}</Txt>
              {circle ? <Txt style={styles.sub}>{circle}</Txt> : null}
            </View>
            <Txt style={{ color: theme.accent }}>›</Txt>
          </Pressable>
        );
      })}
      <Txt style={styles.sub}>{t.personBoothsNote}</Txt>
    </Card>
  );
}

function AppearanceCard({ item: { place, event: e }, day }: { item: Appearance; day: string }) {
  const router = useRouter();
  const [reference, setReference] = useState(false);
  const { t, label, placeName, roleName, timing } = useI18n();
  const kind = place.kind === 'circle' ? t.kindCircle : place.kind === 'corp' ? t.kindCorp : place.kind === 'area' ? t.kindPublic : t.kindPending;
  const location = place.kind === 'circle' ? t.circleSpot(place.booth) : `${label(zoneName(place.hall))}${place.booth ? ` #${place.booth}` : ''}`;
  return (
    <Card>
      <View style={styles.tags}>
        <Tag label={kind} color={theme.other} />
      </View>
      <Button label={`${placeName(place)} ›`} color={theme.card} onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id, day, tab: 'cos' } })} />
      <Txt style={styles.sub}>{location}</Txt>
      {e.character && place.kind !== 'circle' ? <Txt>{t.roleLine(roleName(e))}</Txt> : null}
      <View style={styles.time}>
        <Icon name="clock" size={14} color={theme.cos} />
        <Txt style={styles.timeText}>{isActiveState(e) ? timing(e, day) : t.cancelled}</Txt>
      </View>
      <BoothPresence event={e} day={day} />
      <SessionFavorites event={e} day={day} />
      <AddToCalendar event={e} place={place} day={day} />
      {visibleNotes(e) ? <Txt style={styles.notes}>{visibleNotes(e)}</Txt> : null}
      {place.kind === 'circle' ? <CircleMenu event={e} /> : null}
      <View style={styles.links}>
        {e.source ? <LinkButton label={t.announcement} url={e.source} /> : null}
        {e.reference && e.reference !== e.source ? <LinkButton label={t.roleSource} url={e.reference} /> : null}
      </View>
      {e.characterImage ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: reference }} hitSlop={8} style={styles.toggle} onPress={() => setReference(!reference)}>
            <Txt style={styles.sub}>{t.showRoleImage}</Txt>
            <Icon name={reference ? 'up' : 'down'} size={16} color={theme.sub} />
          </Pressable>
          {reference ? (
            <View style={styles.gallery}>
              <Photo url={e.characterImage} caption={e.characterImageLabel || t.searchRoleImage} source={eventImageSource(e.characterImage, e)} />
            </View>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  barTitle: { flex: 1, color: theme.sub },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: size.title, lineHeight: 31 },
  heading: { fontSize: size.large },
  sub: { color: theme.sub, fontSize: size.small },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  time: { flexDirection: 'row', gap: 6 },
  timeText: { color: theme.cos, fontSize: size.small, flex: 1, lineHeight: 20 },
  notes: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  booth: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, padding: 8, borderWidth: 2, borderColor: theme.sunken, backgroundColor: theme.bg },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
