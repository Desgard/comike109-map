// 点名字进 Coser 资料页;没有资料的(占位名单)按普通文字显示。
import { useRouter } from 'expo-router';
import { Pressable, type StyleProp, type TextStyle } from 'react-native';
import { displayPerson, profileOfEvent } from '../lib/profiles';
import type { EventRecord } from '../lib/types';
import { useData } from '../state/data';
import { theme } from '../theme';
import { Txt } from './pixel';
import { useI18n } from '../state/lang';

export function useOpenProfile() {
  const router = useRouter();
  return (key: string) => router.push({ pathname: '/coser/[key]', params: { key } });
}

export function CoserName({ event, style }: { event: EventRecord; style?: StyleProp<TextStyle> }) {
  const { places } = useData();
  const open = useOpenProfile();
  const { t, label } = useI18n();
  const key = profileOfEvent(places, event)?.key;
  if (!key) return <Txt style={style}>{label(displayPerson(event.coser))}</Txt>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t.profileOf(event.coser)} hitSlop={6} onPress={() => open(key)}>
      <Txt style={[style, { color: theme.accent }]}>{displayPerson(event.coser)} ›</Txt>
    </Pressable>
  );
}
