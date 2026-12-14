import * as Linking from 'expo-linking';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import type { SavedCoser } from '../lib/favorites';
import { DAYS, WEEKDAY } from '../lib/model';
import type { Place } from '../lib/types';
import { useFavorites } from '../state/favorites';
import { hallColor, size, theme } from '../theme';
import { Icon, type IconName, Mascot, PixelBox, Txt } from './pixel';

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
            <Txt numberOfLines={1} style={{ color: active ? theme.card : theme.ink }}>{o.label}</Txt>
            {o.sub ? <Txt style={{ color: active ? theme.yellow : theme.sub, fontSize: size.small }}>{o.sub}</Txt> : null}
          </Pressable>
        );
      })}
    </PixelBox>
  );
}

export function DayPicker({ day, onChange }: { day: string; onChange: (d: string) => void }) {
  return (
    <Segmented
      value={day}
      onChange={onChange}
      options={[{ value: '', label: '三天', sub: '总览' }, ...DAYS.map((d) => ({ value: d as string, label: `12/${d}`, sub: WEEKDAY[d] }))]}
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
  const zone = place.hall.startsWith('west') ? '西' : place.hall.startsWith('south') ? '南' : place.kind === 'circle' ? '同人' : '摄影';
  const number = place.booth || (place.kind === 'area' ? '区' : '?');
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
  const { ids, toggle } = useFavorites();
  return <HeartButton on={ids.has(id)} size={size} onPress={() => toggle(id)} />;
}

export function CoserFavoriteButton({ coser, size }: { coser: SavedCoser; size?: number }) {
  const { cosers, toggleCoser } = useFavorites();
  const on = cosers.some((c) => c.key === coser.key);
  return <HeartButton on={on} name={coser.name} size={size} onPress={() => toggleCoser(coser)} />;
}

function HeartButton({ on, name = '', size: s = 26, onPress }: { on: boolean; name?: string; size?: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={(on ? '取消收藏' : '收藏') + name} hitSlop={12} onPress={onPress}>
      <Icon name={on ? 'heartFill' : 'heart'} size={s} color={on ? theme.accent : theme.sub} />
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
          <Txt style={{ color: text }}>{props.label}</Txt>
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
        <Txt style={{ fontSize: size.small }}>{label}</Txt>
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
