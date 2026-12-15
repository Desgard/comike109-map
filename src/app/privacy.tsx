import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../components/pixel';
import { Sides } from '../components/Sides';
import { Card, IconButton, LinkButton, Segmented } from '../components/ui';
import { PRIVACY_URL } from '../lib/links';
import { useI18n } from '../state/lang';
import { useConsent } from '../state/telemetry';
import { size, theme } from '../theme';

export default function PrivacyScreen() {
  return <Sides edges={['left', 'right']}><PrivacyContent /></Sides>;
}

function PrivacyContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { consent, setConsent } = useConsent();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/info'));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="back" label={t.back} onPress={back} />
        <Txt style={styles.title}>{t.privacyTitle}</Txt>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Card>
          <Txt style={styles.body}>{t.privacy}</Txt>
          <Txt>{t.shareData}</Txt>
          <Segmented<'on' | 'off'>
            value={consent ? 'on' : 'off'}
            onChange={(v) => setConsent(v === 'on')}
            options={[{ value: 'off', label: t.switchOff }, { value: 'on', label: t.switchOn }]}
          />
          <View style={styles.links}>
            <LinkButton label={t.privacyPolicy} url={PRIVACY_URL} />
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  title: { flex: 1, fontSize: size.title, lineHeight: 31 },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  body: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
