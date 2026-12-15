import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../components/pixel';
import { Sides } from '../components/Sides';
import { Card, IconButton } from '../components/ui';
import { releasedVersions } from '../lib/changelog';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';

export default function ChangelogScreen() {
  return <Sides edges={['left', 'right']}><ChangelogContent /></Sides>;
}

function ChangelogContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, lang } = useI18n();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/info'));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="back" label={t.back} onPress={back} />
        <Txt style={styles.title}>{t.changelogTitle}</Txt>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        {releasedVersions().map((e) => (
          <Card key={e.version}>
            <View style={styles.head}>
              <Txt style={styles.version}>{e.version}</Txt>
              <Txt style={styles.date}>{e.date}</Txt>
            </View>
            {e.notes[lang].map((note) => (
              <View key={note} style={styles.note}>
                <Txt style={styles.body}>·</Txt>
                <Txt style={[styles.body, { flex: 1 }]}>{note}</Txt>
              </View>
            ))}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  title: { flex: 1, fontSize: size.title, lineHeight: 31 },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  version: { fontSize: size.large },
  date: { color: theme.sub, fontSize: size.small },
  note: { flexDirection: 'row', gap: 6 },
  body: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
});
