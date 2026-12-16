// 首页的新版提示条和「资料」页的版本卡片。
import * as Updates from 'expo-updates';
import { useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { formatUpdateTime, releaseName, RELEASES_PAGE, TESTFLIGHT_URL } from '../lib/update';
import { useUpdate } from '../state/update';
import { size, theme } from '../theme';
import { PixelBox, Txt } from './pixel';
import { Button, Card, LinkButton } from './ui';
import { useI18n } from '../state/lang';

function Action() {
  const { current, status, release, percent, install } = useUpdate();
  const { t } = useI18n();
  if (!release) return null;
  if (Platform.OS !== 'android') return <Button label={t.openTestFlight} color={theme.pink} onPress={install} />;
  const label =
    status === 'downloading' ? t.updatingPercent(percent) : status === 'ready' ? t.installApk : t.updateTo(releaseName(release, current), Math.round(release.size / 1048576));
  return (
    <>
      <Button label={label} color={theme.pink} disabled={status === 'downloading' || status === 'checking'} onPress={install} />
      {status === 'error' ? (
        <View style={styles.fallback}>
          <Txt style={styles.sub}>{t.updateFailed}</Txt>
          <LinkButton label={t.openDownloads} url={RELEASES_PAGE} />
        </View>
      ) : null}
    </>
  );
}

// 热更新(expo-updates)的状态行。后台自动下载的和手动检查下载的都显示在这一行;
// 已下载待生效时,手动检查的结果换成带「立即重启 / 稍后」的提示,不再重复显示这一行。
function ContentStatus() {
  const { currentlyRunning, isDownloading, isUpdatePending } = Updates.useUpdates();
  const { status } = useUpdate();
  const { t } = useI18n();
  if (__DEV__ || !Updates.isEnabled || status === 'restart') return null;
  const label = isUpdatePending
    ? t.contentPending
    : isDownloading
      ? t.contentDownloading
      : currentlyRunning.isEmbeddedLaunch
        ? t.contentEmbedded
        : t.contentUpdated(formatUpdateTime(currentlyRunning.createdAt)).trimEnd();
  return <Txt style={styles.sub}>{label}</Txt>;
}

function CheckResult() {
  const { status, later, restart } = useUpdate();
  const { t } = useI18n();
  switch (status) {
    case 'latest':
      return <Txt style={styles.sub}>{t.upToDate}</Txt>;
    case 'hotFailed':
      return <Txt style={styles.sub}>{t.hotCheckFailed}</Txt>;
    case 'majorFailed':
    case 'checkFailed':
      return (
        <View style={styles.fallback}>
          <Txt style={styles.sub}>{status === 'majorFailed' ? t.majorCheckFailed : t.checkFailed}</Txt>
          {Platform.OS === 'android' ? <LinkButton label={t.openDownloads} url={RELEASES_PAGE} /> : <LinkButton label={t.openTestFlight} url={TESTFLIGHT_URL} />}
        </View>
      );
    case 'restart':
      return (
        <>
          <Txt style={styles.sub}>{t.restartReady}</Txt>
          <View style={styles.row}>
            <Button label={t.restartNow} color={theme.pink} style={styles.rowButton} onPress={restart} />
            <Button label={t.restartLater} color={theme.card} style={styles.rowButton} onPress={later} />
          </View>
        </>
      );
    default:
      return null;
  }
}

export function UpdateBanner() {
  const { release } = useUpdate();
  if (!release || Platform.OS !== 'android') return null;
  return (
    <View style={styles.banner}>
      <Action />
    </View>
  );
}

export function VersionCard() {
  const { current, status, release, check } = useUpdate();
  const { t } = useI18n();
  const router = useRouter();
  const busy = status === 'checking' || status === 'downloading';
  return (
    <Card>
      <Txt style={styles.heading}>{t.version(current)}</Txt>
      <ContentStatus />
      {release ? <Txt style={styles.sub}>{(Platform.OS === 'android' ? t.newVersion : t.newVersionIos)(releaseName(release, current))}</Txt> : null}
      <Action />
      <Button label={status === 'checking' ? t.checking : t.checkVersion} disabled={busy} onPress={check} />
      <CheckResult />
      <Pressable accessibilityRole="button" onPress={() => router.push('/changelog')}>
        {({ pressed }) => (
          <PixelBox unit={2} shadow={!pressed} contentStyle={styles.history}>
            <Txt style={{ flex: 1 }}>{t.changelogTitle}</Txt>
            <Txt style={{ color: theme.sub }}>›</Txt>
          </PixelBox>
        )}
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: 14, gap: 6 },
  heading: { fontSize: size.large },
  sub: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  fallback: { gap: 6, alignItems: 'flex-start' },
  row: { flexDirection: 'row', gap: 8 },
  rowButton: { flex: 1 },
  history: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44 },
});
