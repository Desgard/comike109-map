import * as Linking from 'expo-linking';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import type { SavedCoser } from '../lib/favorites';
import { sessionKey } from '../lib/agenda';
import { parseSlot } from '../lib/calendar';
import { DAYS, isActiveState } from '../lib/model';
import type { EventRecord, Place } from '../lib/types';
import { useFavorites } from '../state/favorites';
import { hallColor, size, theme } from '../theme';
import { Icon, type IconName, Mascot, PixelBox, Txt } from './pixel';
import { useI18n } from '../state/lang';

export function Segmented<T extends string>(props: {
  value: T;
  options: { value: T; label: string; sub?: string }[];
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PixelBox color={theme.sunken} style={props.style} contentStyle={styles.segmented}>
      {props.options.map((o) => {
        const active = o.value === props.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => props.onChange(o.value)}
            style={[styles.segment, active && { backgroundColor: theme.ink }]}
          >
            <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: active ? theme.card : theme.ink }}>{o.label}</Txt>
            {o.sub ? <Txt style={{ color: active ? theme.yellow : theme.sub, fontSize: size.small }}>{o.sub}</Txt> : null}
          </Pressable>
        );
      })}
    </PixelBox>
  );
}

export function DayPicker({ day, onChange }: { day: string; onChange: (d: string) => void }) {
  const { t } = useI18n();
  return (
    <Segmented
      value={day}
      onChange={onChange}
      options={[{ value: '', label: t.allDays, sub: t.overview }, ...DAYS.map((d) => ({ value: d as string, label: `12/${d}`, sub: t.weekday[d] }))]}
    />
  );
}

export function Chips<T extends string>(props: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips}>
      {props.options.map(([value, label]) => {
        const active = value === props.value;
        return (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => props.onChange(value)}>
            <PixelBox color={active ? theme.pink : theme.card} shadow={!active} unit={2} contentStyle={styles.chip}>
              <Txt>{label}</Txt>
            </PixelBox>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Tag({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: color }]}>
      <Txt style={{ color: '#FFFFFF', fontSize: size.small }}>{label}</Txt>
    </View>
  );
}

export function BoothBadge({ place, large }: { place: Place; large?: boolean }) {
  const { lang } = useI18n();
  const zone = place.hall.startsWith('west')
    ? lang === 'en' ? 'W' : lang === 'ko' ? '서' : '西'
    : place.hall.startsWith('south')
      ? lang === 'en' ? 'S' : lang === 'ko' ? '남' : '南'
      : place.kind === 'circle'
        ? lang === 'en' ? 'Circle' : lang === 'ko' ? '동인' : '同人'
        : lang === 'en' ? 'Photo' : lang === 'ko' ? '촬영' : lang === 'ja' ? '撮影' : '摄影';
  const number = place.booth || (place.kind === 'area' ? (lang === 'en' ? '★' : lang === 'ko' ? '구역' : '区') : '?');
  return (
    <PixelBox color={hallColor(place.hall)} style={[styles.badge, large && styles.badgeLarge]} contentStyle={styles.badgeContent}>
      <Txt style={styles.badgeZone}>{zone}</Txt>
      <Txt style={[styles.badgeNumber, large && { fontSize: size.title }]} numberOfLines={1} adjustsFontSizeToFit>
        {number}
      </Txt>
    </PixelBox>
  );
}

export function FavoriteButton({ id, size }: { id: string; size?: number }) {
  const { t } = useI18n();
  const { ids, toggle } = useFavorites();
  return <HeartButton kind="star" on={ids.has(id)} size={size} label={(ids.has(id) ? t.unfavoriteBooth : t.favoriteBooth)} onPress={() => toggle(id)} />;
}

export function CoserFavoriteButton({ coser, size, style }: { coser: SavedCoser; size?: number; style?: StyleProp<ViewStyle> }) {
  const { cosers, toggleCoser } = useFavorites();
  const on = cosers.some((c) => c.key === coser.key);
  return <HeartButton on={on} name={coser.name} size={size} style={style} onPress={() => toggleCoser(coser)} />;
}

/** 一条出演/活动记录里的每个已公布时段各一颗心:收藏单个场次(day 为空时列全部日期)。 */
export function SessionFavorites({ event, day }: { event: EventRecord; day: string }) {
  const { t } = useI18n();
  const { sessions, toggleSession } = useFavorites();
  if (!isActiveState(event)) return null;
  const rows = [...new Set(event.slots)]
    .map((slot) => ({ slot, s: parseSlot(slot) }))
    .filter((r): r is { slot: string; s: NonNullable<ReturnType<typeof parseSlot>> } => !!r.s && (!day || r.s.day === day))
    .sort((a, b) => a.s.day.localeCompare(b.s.day) || a.s.startHour * 60 + a.s.startMinute - (b.s.startHour * 60 + b.s.startMinute));
  if (!rows.length) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <View style={styles.sessions}>
      {rows.map(({ slot, s }) => {
        const key = sessionKey(event.id, slot);
        return (
          <View key={slot} style={styles.session}>
            <Txt style={{ flex: 1, fontSize: size.small }}>{day ? '' : `12/${s.day} `}{pad(s.startHour)}:{pad(s.startMinute)}~{pad(s.endHour)}:{pad(s.endMinute)}</Txt>
            <HeartButton on={sessions.has(key)} size={24} label={(sessions.has(key) ? t.unfavoriteSession : t.favoriteSession)} onPress={() => toggleSession(key)} />
          </View>
        );
      })}
    </View>
  );
}

/** 收藏按钮:kind=heart 为 Coser/场次(桃心),star 为展台/摊位(像素星标)。 */
function HeartButton({ kind = 'heart', on, name = '', label, size: s = 26, style, onPress }: { kind?: 'heart' | 'star'; on: boolean; name?: string; label?: string; size?: number; style?: StyleProp<ViewStyle>; onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? (on ? t.unfavorite : t.favorite)(name)} hitSlop={style ? 4 : 12} onPress={onPress} style={style}>
      <Icon name={kind === 'star' ? (on ? 'starFill' : 'star') : on ? 'heartFill' : 'heart'} size={s} color={on ? (kind === 'star' ? theme.star : theme.accent) : theme.sub} />
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}>
      <PixelBox shadow contentStyle={styles.iconButton}>
        <Icon name={icon} size={22} />
      </PixelBox>
    </Pressable>
  );
}

export function Button(props: { label: string; onPress: () => void; icon?: IconName; color?: string; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const color = props.color ?? theme.yellow;
  const text = color === theme.ink ? theme.card : theme.ink;
  return (
    <Pressable accessibilityRole="button" disabled={props.disabled} onPress={props.onPress} style={[props.style, props.disabled && { opacity: 0.6 }]}>
      {({ pressed }) => (
        <PixelBox color={color} shadow={!pressed} contentStyle={styles.button}>
          {props.icon ? <Icon name={props.icon} size={18} color={text} /> : null}
          <Txt style={{ color: text, flexShrink: 1, textAlign: 'center' }}>{props.label}</Txt>
        </PixelBox>
      )}
    </Pressable>
  );
}

export const openUrl = (url: string) => Linking.openURL(url).catch(() => {});

export function LinkButton({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => openUrl(url)}>
      <PixelBox unit={2} contentStyle={styles.link}>
        <Txt style={{ fontSize: size.small, flexShrink: 1 }}>{label}</Txt>
        <Icon name="link" size={12} color={theme.sub} />
      </PixelBox>
    </Pressable>
  );
}

export function Card({ children, style, contentStyle }: { children: ReactNode; style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle> }) {
  return (
    <PixelBox shadow style={style} contentStyle={[styles.card, contentStyle]}>
      {children}
    </PixelBox>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Mascot width={80} />
      <Txt style={{ color: theme.sub, textAlign: 'center', lineHeight: 24 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  sessions: { gap: 2 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  segmented: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 3, gap: 2 },
  chipScroll: { flexGrow: 0 },
  chips: { gap: 6, paddingHorizontal: 14, paddingVertical: 1 },
  chip: { minHeight: 32, paddingHorizontal: 11, justifyContent: 'center' },
  tag: { paddingHorizontal: 6, paddingVertical: 3 },
  badge: { width: 58, height: 58 },
  badgeLarge: { width: 74, height: 74 },
  badgeContent: { height: '100%', alignItems: 'center', justifyContent: 'center', gap: 3 },
  badgeZone: { color: '#FFFFFFDD', fontSize: size.small },
  badgeNumber: { color: '#FFFFFF', fontSize: size.large },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', gap: 8, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, minHeight: 30 },
  card: { padding: 10, gap: 8 },
  empty: { alignItems: 'center', gap: 14, padding: 40 },
});
