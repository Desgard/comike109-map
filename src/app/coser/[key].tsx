import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Txt } from '../../components/pixel';
import { Photo } from '../../components/RemoteImage';
import { Sides } from '../../components/Sides';
import { Button, Card, CoserFavoriteButton, DayPicker, IconButton, LinkButton, Empty, Tag } from '../../components/ui';
import { activeOn, isActiveState, roleLabel, timing, zoneName } from '../../lib/model';
import { type Account, accountHandle, accountsFor, type Appearance, personMeta, portraitOf, profileIndex } from '../../lib/profiles';
import { splitAliases } from '../../lib/text';
import { useData } from '../../state/data';
import { size, theme } from '../../theme';

export default function CoserScreen() {
  return <Sides edges={['left', 'right']}><CoserContent /></Sides>;
}

function CoserContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const { places } = useData();
  const [day, setDay] = useState('');
  const profile = profileIndex(places).all.get(key);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const bar = (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
      <IconButton icon="back" label="返回" onPress={back} />
      <Txt style={styles.barTitle}>Coser 资料</Txt>
    </View>
  );

  if (!profile)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {bar}
        <Empty text="这位 Coser 已不在最新资料里" />
      </View>
    );

  const accounts = accountsFor(profile);
  const portrait = portraitOf(profile);
  const alternate = splitAliases(personMeta(profile.name)[1])[0];
  const visible = profile.events.filter((a) => activeOn(a.event, day));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {bar}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={{ gap: 6 }}>
          <View style={styles.name}>
            <Txt style={[styles.title, { flex: 1 }]}>{profile.name}</Txt>
            <CoserFavoriteButton coser={profile} size={32} />
          </View>
          {alternate && alternate.toLowerCase() !== profile.name.toLowerCase() ? <Txt style={styles.sub}>{alternate}</Txt> : null}
          <View style={styles.tags}>
            {profile.events.some((a) => a.event.state === 'confirmed') ? (
              <Tag label="C109 已有公开出展记录" color={theme.cos} />
            ) : (
              <Tag label="C109 暂未确认出展" color={theme.sub} />
            )}
          </View>
        </View>

        {portrait ? (
          <Card contentStyle={styles.gallery}>
            <Photo url={portrait.photo} caption={portrait.photoLabel} />
          </Card>
        ) : null}

        <Accounts accounts={accounts} />

        <Txt style={styles.heading}>▶ C109 公开出展 · 日本时间</Txt>
        {!profile.events.length ? (
          <Empty text="暂未找到本届公开出展公告" />
        ) : (
          <>
            <DayPicker day={day} onChange={setDay} />
            {visible.map((a) => <AppearanceCard key={a.event.id} item={a} day={day} />)}
            {!visible.length ? <Txt style={styles.sub}>这一天暂无已确认出展。</Txt> : null}
            {day && profile.events.some((a) => !a.event.dates.length) ? <Txt style={styles.sub}>日期尚未公布的活动可在「三天总览」里看。</Txt> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Accounts({ accounts }: { accounts: Account[] }) {
  const [open, setOpen] = useState(false);
  const sources = [...new Map(accounts.filter((a) => a.source).map((a) => [a.source, a.label]))];
  return (
    <Card>
      <Txt style={styles.heading}>本人公开账号</Txt>
      {accounts.length ? (
        <>
          <View style={styles.links}>
            {accounts.map((a) => <LinkButton key={a.url} label={`${a.label} ${accountHandle(a)}`.trim()} url={a.url} />)}
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} style={styles.toggle} onPress={() => setOpen(!open)}>
            <Txt style={styles.sub}>账号核实来源</Txt>
            <Icon name={open ? 'up' : 'down'} size={16} color={theme.sub} />
          </Pressable>
          {open ? (
            sources.length ? (
              <View style={styles.links}>
                {sources.map(([url, label]) => <LinkButton key={url} label={`${label} 来源`} url={url} />)}
              </View>
            ) : (
              <Txt style={styles.sub}>来自已核实的本人公开主页。</Txt>
            )
          ) : null}
        </>
      ) : (
        <Txt style={styles.sub}>暂未核实公开账号。</Txt>
      )}
    </Card>
  );
}

function AppearanceCard({ item: { place, event: e }, day }: { item: Appearance; day: string }) {
  const router = useRouter();
  const [reference, setReference] = useState(false);
  const kind = place.kind === 'circle' ? '同人摊位' : place.kind === 'corp' ? '企业出演' : place.kind === 'area' ? '公开摄影区' : '待核实';
  const location = place.kind === 'circle' ? (place.booth ? `摊位 ${place.booth}` : '摊位待公布') : `${zoneName(place.hall)}${place.booth ? ` #${place.booth}` : ''}`;
  return (
    <Card>
      <View style={styles.tags}>
        <Tag label={kind} color={theme.other} />
      </View>
      <Button label={`${place.name} ›`} color={theme.card} onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id, day, tab: 'cos' } })} />
      <Txt style={styles.sub}>{location}</Txt>
      {e.character && place.kind !== 'circle' ? <Txt>角色 · {roleLabel(e)}</Txt> : null}
      <View style={styles.time}>
        <Icon name="clock" size={14} color={theme.cos} />
        <Txt style={styles.timeText}>{isActiveState(e) ? timing(e, day) : '已取消'}</Txt>
      </View>
      {e.notes ? <Txt style={styles.notes}>{e.notes}</Txt> : null}
      <View style={styles.links}>
        {e.source ? <LinkButton label="出展原公告" url={e.source} /> : null}
        {e.reference && e.reference !== e.source ? <LinkButton label="活动／角色来源" url={e.reference} /> : null}
      </View>
      {e.characterImage ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: reference }} hitSlop={8} style={styles.toggle} onPress={() => setReference(!reference)}>
            <Txt style={styles.sub}>查看角色参考图</Txt>
            <Icon name={reference ? 'up' : 'down'} size={16} color={theme.sub} />
          </Pressable>
          {reference ? (
            <View style={styles.gallery}>
              <Photo url={e.characterImage} caption={e.characterImageLabel || '检索用角色参考图'} />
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
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
