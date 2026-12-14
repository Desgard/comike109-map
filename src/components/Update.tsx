// 首页的新版提示条和「资料」页的版本卡片。
import { StyleSheet, View } from 'react-native';
import { RELEASES_PAGE } from '../lib/update';
import { useUpdate } from '../state/update';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { Button, Card, LinkButton } from './ui';

function Action() {
  const { status, release, percent, install } = useUpdate();
  if (!release) return null;
  const label =
    status === 'downloading' ? `下载中 ${percent}%` : status === 'ready' ? '安装' : `更新到 ${release.version}(${Math.round(release.size / 1048576)}MB)`;
  return (
    <>
      <Button label={label} color={theme.pink} disabled={status === 'downloading'} onPress={install} />
      {status === 'error' ? (
        <View style={styles.fallback}>
          <Txt style={styles.sub}>下载或安装没成功,可重试或用浏览器下载</Txt>
          <LinkButton label="打开下载页" url={RELEASES_PAGE} />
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
  return (
    <Card>
      <Txt style={styles.heading}>版本 {current}</Txt>
      {supported ? (
        <>
          {release ? <Txt style={styles.sub}>发现新版 {release.version}。安装时如提示未知来源,按系统指引允许一次即可;收藏会保留。</Txt> : null}
          <Action />
          {release ? null : (
            <>
              <Button label={status === 'checking' ? '检查中…' : '检查新版本'} disabled={status === 'checking'} onPress={check} />
              {status === 'latest' ? <Txt style={styles.sub}>已经是最新版。</Txt> : null}
              {status === 'error' ? (
                <View style={styles.fallback}>
                  <Txt style={styles.sub}>检查失败,请稍后再试</Txt>
                  <LinkButton label="打开下载页" url={RELEASES_PAGE} />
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
