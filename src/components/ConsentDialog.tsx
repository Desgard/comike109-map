// 首次启动时征求同意;选之前盖住整个界面,选哪个都能正常使用。
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRIVACY_URL } from '../lib/links';
import { useI18n } from '../state/lang';
import { useConsent } from '../state/telemetry';
import { size, theme } from '../theme';
import { Mascot, Txt } from './pixel';
import { Button, Card, LinkButton } from './ui';

export function ConsentDialog() {
  const { consent, setConsent } = useConsent();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  if (consent !== null) return null;
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingLeft: insets.left + 20, paddingRight: insets.right + 17 },
        ]}
      >
        <Card style={styles.card} contentStyle={styles.content}>
          <View style={styles.center}>
            <Mascot width={72} />
          </View>
          <Txt style={styles.title}>{t.consentTitle}</Txt>
          <Txt style={styles.body}>{t.privacy}</Txt>
          <Txt style={styles.body}>{t.consentHint}</Txt>
          <Button label={t.consentAllow} color={theme.pink} onPress={() => setConsent(true)} />
          <Button label={t.consentDeny} color={theme.card} onPress={() => setConsent(false)} />
          <View style={styles.center}>
            <LinkButton label={t.privacyPolicy} url={PRIVACY_URL} />
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(42, 30, 74, 0.6)' },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 420 },
  content: { padding: 16, gap: 12 },
  center: { alignItems: 'center' },
  title: { fontSize: size.large, textAlign: 'center' },
  body: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
});
