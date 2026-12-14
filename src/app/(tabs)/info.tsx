import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOpenProfile } from '../../components/CoserName';
import { Mascot, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { Button, Card, LinkButton, Tag } from '../../components/ui';
import { VersionCard } from '../../components/Update';
import { normalizeName, zoneName } from '../../lib/model';
import { profileKeyFor } from '../../lib/profiles';
import { site } from '../../lib/site';
import { formatJst, useData } from '../../state/data';
import { size, theme } from '../../theme';

const originText = { bundled: '安装包内置快照', cache: '本机缓存', network: '刚从网络取得' };

export default function InfoScreen() {
  return <Sides><InfoContent /></Sides>;
}

function InfoContent() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const openProfile = useOpenProfile();
  const { data, places, origin, checkedAt, offline, refreshing, refresh } = useData();
  const [download, setDownload] = useState('');

  const images = [
    ...new Set([
      ...data.events.flatMap((e) => [e.photo, e.characterImage]),
      ...Object.values(site.icons).flat().map(([, url]) => url),
      site.yostarPhoto,
      site.areaLinks.guide,
    ].filter(Boolean)),
  ];

  async function prefetch() {
    let ok = 0;
    for (let i = 0; i < images.length; i += 4) {
      setDownload(`下载中 ${i}/${images.length}…`);
      const results = await Promise.all(images.slice(i, i + 4).map((url) => Image.prefetch(url, 'disk').catch(() => false)));
      ok += results.filter(Boolean).length;
    }
    setDownload(`已缓存 ${ok}/${images.length} 张`);
  }

  const sources: [string, string][] = [...site.sources];
  if (data.mapUrl) sources.splice(3, 0, ['官方精确展位图', data.mapUrl]);

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}>
      <Txt style={styles.title}>资料</Txt>

      <Card contentStyle={styles.hero}>
        <Mascot width={72} />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt style={styles.heading}>Comic Market 109</Txt>
          <Txt style={styles.body}>2026/12/29~31 东京国际展示场{'\n'}企业区 10:30~17:00,31日到16:00{'\n'}(日本时间)</Txt>
        </View>
      </Card>

      <Card>
        <Txt style={styles.heading}>数据与离线</Txt>
        <Txt style={styles.body}>
          资料更新 {formatJst(data.updated)} JST · {data.events.length} 条{'\n'}
          当前使用:{originText[origin]}
          {offline ? '\n网络不可用,仍可浏览已有资料' : checkedAt ? '\n已与来源同步,打开期间每 90 秒检查一次' : ''}
        </Txt>
        <Button label={refreshing ? '检查中…' : '立即检查更新'} disabled={refreshing} onPress={refresh} />
        <Button label={download || `预下载全部图片(${images.length}张)`} color={theme.pink} disabled={download.startsWith('下载中')} onPress={prefetch} />
        <Txt style={styles.body}>会场网络很差,出发前请在 Wi-Fi 下点一次预下载。</Txt>
      </Card>

      <VersionCard />

      <Card>
        <Txt style={styles.heading}>重点关注({site.watch.length}人)</Txt>
        {site.watch.map(([name, url]) => {
          const hits = places.filter((p) => p.entries.some((e) => e.state === 'confirmed' && normalizeName(e.coser) === normalizeName(name)));
          return (
            <View key={name} style={styles.watch}>
              <View style={styles.watchHead}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`${name}的资料`}
                  hitSlop={6}
                  style={{ flex: 1 }}
                  onPress={() => {
                    const key = profileKeyFor(places, { coser: name });
                    if (key) openProfile(key);
                  }}
                >
                  <Txt style={{ color: theme.accent }}>{name} ›</Txt>
                </Pressable>
                <Tag label={hits.length ? '已确认' : '待核实'} color={hits.length ? theme.cos : theme.sub} />
              </View>
              {hits.map((p) => (
                <Pressable key={p.id} style={styles.watchPlace} onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id } })}>
                  <Txt style={{ color: theme.accent, fontSize: size.small }}>{zoneName(p.hall)}{p.booth ? ` #${p.booth}` : ''} · {p.name} ›</Txt>
                </Pressable>
              ))}
              {url ? <View style={{ alignSelf: 'flex-start' }}><LinkButton label="个人主页" url={url} /></View> : null}
            </View>
          );
        })}
      </Card>

      <Card>
        <Txt style={styles.heading}>官方资料</Txt>
        <View style={styles.links}>
          {sources.map(([label, url]) => <LinkButton key={label} label={label} url={url} />)}
        </View>
      </Card>

      <Txt style={styles.body}>
        非官方应用,与 Comic Market 准备会及各参展方无关。资料整理自公开公告,可能有误或过期,以官方公告和现场指引为准。图片版权归原权利人所有。{'\n'}字体:缝合像素字体 Fusion Pixel Font(SIL OFL 1.1)。
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingLeft: 14, paddingRight: 11, gap: 8, paddingBottom: 32 },
  title: { fontSize: size.title, paddingBottom: 4 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontSize: size.large },
  body: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  watch: { borderTopWidth: 2, borderTopColor: theme.sunken, paddingTop: 9, gap: 6 },
  watchHead: { flexDirection: 'row', alignItems: 'center' },
  watchPlace: { minHeight: 24, justifyContent: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
