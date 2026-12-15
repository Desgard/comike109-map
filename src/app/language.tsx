import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PixelBox, Txt } from '../components/pixel';
import { Sides } from '../components/Sides';
import { IconButton } from '../components/ui';
import { LANGS } from '../lib/i18n';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';

// 像素勾选(10×8)
const CHECK = ['........##', '.......##.', '......##..', '#....##...', '##..##....', '.####.....', '..##......'];
const checkPath = CHECK.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('');

export default function LanguageScreen() {
  return <Sides edges={['left', 'right']}><LanguageContent /></Sides>;
}

function LanguageContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, lang, setLang } = useI18n();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/info'));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="back" label={t.back} onPress={back} />
        <Txt style={styles.title}>{t.language}</Txt>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        {LANGS.map(([code, name]) => {
          const active = code === lang;
          return (
            <Pressable key={code} accessibilityRole="radio" accessibilityState={{ selected: active }} accessibilityLabel={name} onPress={() => setLang(code)}>
              {({ pressed }) => (
                <PixelBox shadow={!pressed} color={active ? theme.yellow : theme.card} contentStyle={styles.row}>
                  <Txt style={styles.name}>{name}</Txt>
                  {active ? (
                    <Svg width={30} height={24} viewBox="0 0 10 7">
                      <Path d={checkPath} fill={theme.ink} />
                    </Svg>
                  ) : null}
                </PixelBox>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  title: { flex: 1, fontSize: size.title, lineHeight: 31 },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, minHeight: 56 },
  name: { flex: 1, fontSize: size.large },
});
