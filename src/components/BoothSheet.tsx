// 点地图展位后弹出的 COS 快览,对应网页的摊位弹窗。
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLayout } from '../lib/layout';
import { type QuickCard, quickGroups, summarize, timing as timingOf, zoneName } from '../lib/model';
import { compareTimeline, visibleNotes } from '../lib/notes';
import { displayPerson, profileOfEvent } from '../lib/profiles';
import { sortPeople } from '../lib/search';
import { site } from '../lib/site';
import { useData } from '../state/data';
import { useFilters } from '../state/filters';
import type { Place } from '../lib/types';
import { size, theme } from '../theme';
import { ProfilePreview } from './ProfilePreview';
import { Icon, PixelBox, Txt } from './pixel';
import { CropImage, Thumb } from './RemoteImage';
import { BoothBadge, Button, DayPicker, FavoriteButton, Tag } from './ui';
import { useI18n } from '../state/lang';

export const SHEET_HALF = 0.62;

/** side > 0:宽屏右侧面板(值是面板宽度);否则是盖在地图下半部的弹窗 */
export function BoothSheet({ place, initialDay, onClose, side }: { place: Place; initialDay: string; onClose: () => void; side: number }) {
  const router = useRouter();
  const screen = useLayout();
  const { t, label, placeName } = useI18n();
  const name = placeName(place);
  const [day, setDay] = useState(initialDay);
  const [full, setFull] = useState(false);
  /** 展开了资料的那张卡 */
  const [opened, setOpened] = useState('');
  const { places } = useData();
  const { sort } = useFilters();
  const groups = quickGroups(place, day).map((g) => {
    // 先按已公布的时段/出场顺序,同一时间内再按名字排
    const order = sortPeople(g.cards.map((c) => c.event), sort.cos).sort((a, b) => compareTimeline(a, b, g.day || day));
    return { ...g, cards: order.map((e) => g.cards.find((c) => c.event === e)!) };
  });
  const s = summarize(place, day);
  // 两列卡片:屏宽减去面板描边、内边距和列间距
  const cardWidth = Math.floor(((side || screen.width) - 6 - 24 - 8 - 6) / 2);

  useEffect(() => setDay(initialDay), [initialDay]);
  useEffect(() => setOpened(''), [day]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={side ? { width: side } : [styles.sheet, { height: full ? '100%' : `${SHEET_HALF * 100}%` }]}>
      <PixelBox color={theme.bg} unit={3} style={styles.fill} contentStyle={styles.fill}>
        <View style={styles.head}>
          <BoothBadge place={place} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt style={{ fontSize: size.large }} numberOfLines={2}>{name}</Txt>
            <Txt style={styles.sub} numberOfLines={1}>{label(zoneName(place.hall))} · #{place.booth}{place.original && place.original !== name ? ` · ${place.original}` : ''}</Txt>
          </View>
          <FavoriteButton id={place.id} />
          {side ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel={full ? t.half : t.expand} hitSlop={8} onPress={() => setFull(!full)}>
              <Icon name={full ? 'down' : 'up'} size={28} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={t.close} hitSlop={8} onPress={onClose}>
            <Icon name="close" size={28} />
          </Pressable>
        </View>
        <ScrollView key={`${day}`} contentContainerStyle={styles.content}>
          <DayPicker day={day} onChange={setDay} />
          <Button label={t.navTakeMe} icon="compass" color={theme.pink} onPress={() => router.navigate({ pathname: '/nav', params: { dest: place.id, at: String(Date.now()) } })} />
          {s.free || s.photo || s.event ? (
            <View style={styles.tags}>
              {s.free ? <Tag label={t.hasFree} color={theme.free} /> : null}
              {s.photo ? <Tag label={t.canPhoto} color={theme.photo} /> : null}
              {s.event ? <Tag label={t.eventBonus} color={theme.event} /> : null}
              <Txt style={styles.sub}>{t.seeBelow}</Txt>
            </View>
          ) : null}
          {!groups.length ? <Txt style={styles.empty}>{t.noCos}</Txt> : null}
          {groups.map((g) => (
            <View key={g.day} style={{ gap: 6 }}>
              {!day ? <Txt style={styles.day}>▶ {t.dayTitle[g.day] ?? t.dateTba}</Txt> : null}
              {g.cards.length ? (
                <View style={{ gap: 6 }}>
                  {chunk(g.cards, 2).map((row) => {
                    const open = row.find((c) => `${g.day}|${c.key}` === opened);
                    const profile = open && profileOfEvent(places, open.event);
                    return (
                      <View key={row[0].key} style={{ gap: 6 }}>
                        <View style={styles.grid}>
                          {row.map((c) => (
                            <CosCard key={c.key} card={c} width={cardWidth} open={`${g.day}|${c.key}` === opened} onToggle={() => setOpened(opened === `${g.day}|${c.key}` ? '' : `${g.day}|${c.key}`)} day={g.day || day} />
                          ))}
                        </View>
                        {profile ? <ProfilePreview profile={profile} day={g.day || day} onClose={() => setOpened('')} /> : null}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Txt style={styles.empty}>{t.noListDay(g.day)}</Txt>
              )}
            </View>
          ))}
          <Button label={t.boothDetail} color={theme.yellow} onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id, day } })} />
        </ScrollView>
      </PixelBox>
    </View>
  );
}

const chunk = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

function CosCard({ card, width, open: expanded, onToggle, day }: { card: QuickCard; width: number; open: boolean; onToggle: () => void; day: string }) {
  const e = card.event;
  const { t, roleZh } = useI18n();
  const { places } = useData();
  const [open, setOpen] = useState(false);
  const person = card.notice ? undefined : profileOfEvent(places, e);
  const inner = width - 3 * 2 - 6 * 2;
  const personWidth = Math.floor((inner - 4) * 0.55);
  const roleWidth = inner - 4 - personWidth;
  const height = Math.round(personWidth * 1.2);
  const crop = e.booth === '1111' ? site.yostarCrops[e.coser] : undefined;
  // 合图/海报不当作个人照
  const photo = e.photo && !/合图|阵容图|海报|群像|非 Coser|不是 Coser/.test(e.photoLabel) ? e.photo : '';
  const role = e.characterImage && e.characterImage !== e.photo ? e.characterImage : '';
  const cn = roleZh(e);
  // 没有具体时段但已公布出场顺序时写「第 n 位」
  const orderText = timingOf(e, day, t).includes(t.orderTimeTba) ? timingOf(e, day, t).replace(` · ${t.orderTimeTba}`, '') : '';
  const fresh = !!e.updatedAt && Date.now() - Date.parse(e.updatedAt) < 48 * 3600_000;
  return (
    <Pressable accessible={false} style={{ width }} onPress={() => setOpen(!open)}>
      <PixelBox contentStyle={styles.card}>
        <Pressable
          disabled={!person}
          accessibilityRole={person ? 'button' : undefined}
          accessibilityLabel={person ? t.previewOf(displayPerson(e.coser)) : undefined}
          accessibilityState={{ expanded }}
          onPress={onToggle}
          style={{ gap: 5 }}
        >
        {crop ? (
          <View style={styles.faces}>
            <CropImage url={site.yostarPhoto} source={[1200, 625]} box={crop[0]} width={personWidth} />
            <CropImage url={site.yostarPhoto} source={[1200, 625]} box={crop[1]} width={roleWidth} />
          </View>
        ) : photo || role ? (
          <View style={styles.faces}>
            {photo ? <Thumb url={photo} style={{ width: role ? personWidth : inner, height }} /> : null}
            {role ? <Thumb url={role} fit="contain" style={{ width: photo ? roleWidth : inner, height }} /> : null}
          </View>
        ) : null}
        {card.notice ? (
          <Txt style={styles.name}>{t.listTba}</Txt>
        ) : (
          <Txt style={[styles.name, person && { color: theme.accent }]}>{displayPerson(e.coser)}{person ? (expanded ? ' ▴' : ' ▾') : ''}</Txt>
        )}
        </Pressable>
        {e.character ? (
          <View style={{ gap: 2 }}>
            <Txt>{cn || e.character}</Txt>
            {cn ? <Txt style={styles.sub}>{e.character}</Txt> : null}
          </View>
        ) : card.notice ? null : (
          <Txt style={styles.sub}>{t.roleTba}</Txt>
        )}
        <View style={styles.time}>
          <Icon name="clock" size={12} color={theme.cos} />
          <Txt style={styles.slot}>
            {card.slots.length
              ? card.slots.map((x) => x.slice(3)).join('\n')
              : e.dates.length ? orderText || t.timeTba : t.dateTba}
          </Txt>
        </View>
        <View style={styles.tags}>
          <Tag label={t.confirmed} color={theme.south} />
          {fresh ? <Tag label="NEW" color={theme.free} /> : null}
        </View>
        {visibleNotes(e) ? (
          <Txt style={styles.notes} numberOfLines={open ? undefined : 2}>{visibleNotes(e)}</Txt>
        ) : null}
      </PixelBox>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9 },
  content: { paddingHorizontal: 12, paddingBottom: 20, gap: 10 },
  sub: { color: theme.sub, fontSize: size.small },
  day: { fontSize: size.large, color: theme.accent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  empty: { color: theme.sub, paddingVertical: 6 },
  card: { padding: 6, gap: 5 },
  faces: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  name: { fontSize: size.large, lineHeight: 24 },
  time: { flexDirection: 'row', gap: 5 },
  slot: { color: theme.cos, fontSize: size.small, flex: 1, lineHeight: 18 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  notes: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
});
