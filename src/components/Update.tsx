// 首页的新版提示条和「资料」页的版本卡片。
import { StyleSheet, View } from 'react-native';
import { RELEASES_PAGE } from '../lib/update';
import { useUpdate } from '../state/update';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { Button, Card, LinkButton } from './ui';
import { useI18n } from '../state/lang';

function Action() {
  const { status, release, percent, install } = useUpdate();
  const { t } = useI18n();
  if (!release) return null;
  const label =
    status === 'downloading' ? t.updatingPercent(percent) : status === 'ready' ? t.installApk : t.updateTo(release.version, Math.round(release.size / 1048576));
  return (
    <>
      <Button label={label} color={theme.pink} disabled={status === 'downloading'} onPress={install} />
      {status === 'error' ? (
        <View style={styles.fallback}>
          <Txt style={styles.sub}>{t.updateFailed}</Txt>
          <LinkButton label={t.openDownloads} url={RELEASES_PAGE} />
        </View>
      ) : null}
    </>
  );
}

export function UpdateBanner() {
  const { release } = useUpdate();
  if (!release) return null;
  return (
    <View style={styles.banner}>
      <Action />
    </View>
  );
}

export function VersionCard() {
  const { supported, current, status, release, check } = useUpdate();
  const { t } = useI18n();
  return (
    <Card>
      <Txt style={styles.heading}>{t.version(current)}</Txt>
      {supported ? (
        <>
          {release ? <Txt style={styles.sub}>{t.newVersion(release.version)}</Txt> : null}
          <Action />
          {release ? null : (
            <>
              <Button label={status === 'checking' ? t.checking : t.checkVersion} disabled={status === 'checking'} onPress={check} />
              {status === 'latest' ? <Txt style={styles.sub}>{t.upToDate}</Txt> : null}
              {status === 'error' ? (
                <View style={styles.fallback}>
                  <Txt style={styles.sub}>{t.checkFailed}</Txt>
                  <LinkButton label={t.openDownloads} url={RELEASES_PAGE} />
                </View>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: 14, gap: 6 },
  heading: { fontSize: size.large },
  sub: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  fallback: { gap: 6, alignItems: 'flex-start' },
});
