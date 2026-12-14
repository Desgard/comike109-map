import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mascot, PixelBox, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { AuthorAvatar } from '../../components/AuthorAvatar';
import { AUTHORS } from '../../lib/authors';
import { Button, Card, LinkButton, Segmented } from '../../components/ui';
import { VersionCard } from '../../components/Update';
import { site } from '../../lib/site';
import { formatJst, useData } from '../../state/data';
import { size, theme } from '../../theme';
import { type Lang, LANGS } from '../../lib/i18n';
import { useI18n } from '../../state/lang';
import { useConsent } from '../../state/telemetry';
import { CONTACT_EMAIL, ISSUES_URL, PRIVACY_URL } from '../../lib/links';

export default function InfoScreen() {
  return <Sides><InfoContent /></Sides>;
}

function InfoContent() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data, origin, checkedAt, offline, refreshing, refresh } = useData();
  const { t, lang, setLang, label: fixed } = useI18n();
  // 记数字不记文字,切语言后跟着变
  const [download, setDownload] = useState<{ done: number; ok?: number } | null>(null);

  const { consent, setConsent } = useConsent();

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
      setDownload({ done: i });
      const results = await Promise.all(images.slice(i, i + 4).map((url) => Image.prefetch(url, 'disk').catch(() => false)));
      ok += results.filter(Boolean).length;
    }
    setDownload({ done: images.length, ok });
  }
  const busy = !!download && download.ok === undefined;
  const downloadText = !download ? '' : busy ? t.downloading(download.done, images.length) : t.cached(download.ok!, images.length);

  const sources: [string, string][] = [...site.sources];
  if (data.mapUrl) sources.splice(3, 0, [t.officialMap, data.mapUrl]);

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}>
      <Txt style={styles.title}>{t.infoTitle}</Txt>

      <Card>
        <Txt style={styles.heading}>{lang === 'en' ? t.language : `${t.language} / Language`}</Txt>
        <Segmented<Lang> value={lang} onChange={setLang} options={LANGS.map(([value, label]) => ({ value, label }))} />
      </Card>

      <Card contentStyle={styles.hero}>
        <Mascot width={72} />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt style={styles.heading}>Comic Market 109</Txt>
          <Txt style={styles.body}>{t.eventInfo}</Txt>
        </View>
      </Card>

      <Card>
        <Txt style={styles.heading}>{t.dataTitle}</Txt>
        <Txt style={styles.body}>
          {t.dataSummary(formatJst(data.updated), data.events.length)}{'\n'}
          {t.using(t.origin[origin])}
          {offline ? '\n' + t.offlineNote : checkedAt ? '\n' + t.syncedNote : ''}
        </Txt>
        <Button label={refreshing ? t.checking : t.checkData} disabled={refreshing} onPress={refresh} />
        <Button label={downloadText || t.prefetch(images.length)} color={theme.pink} disabled={busy} onPress={prefetch} />
        <Txt style={styles.body}>{t.prefetchHint}</Txt>
      </Card>

      <VersionCard />

      <Card>
        <Txt style={styles.heading}>{t.privacyTitle}</Txt>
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

      <Card>
        <Txt style={styles.heading}>{t.contact}</Txt>
        <View style={styles.links}>
          <LinkButton label={CONTACT_EMAIL} url={`mailto:${CONTACT_EMAIL}`} />
          <LinkButton label={t.reportIssue} url={ISSUES_URL} />
        </View>
      </Card>

      <Card>
        <Txt style={styles.heading}>{t.aboutAuthors}</Txt>
        {AUTHORS.map((a) => (
          <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={t.aboutAuthor(a.name)} onPress={() => router.push({ pathname: '/author/[id]', params: { id: a.id } })}>
            <PixelBox unit={2} contentStyle={styles.author}>
              <AuthorAvatar id={a.id} size={40} />
              <Txt style={{ flex: 1 }}>{a.name}</Txt>
              <Txt style={{ color: theme.sub }}>›</Txt>
            </PixelBox>
          </Pressable>
        ))}
      </Card>

      <Card>
        <Txt style={styles.heading}>{t.official}</Txt>
        <View style={styles.links}>
          {sources.map(([label, url]) => <LinkButton key={label} label={fixed(label)} url={url} />)}
        </View>
      </Card>

      <Txt style={styles.body}>
        {t.disclaimer}
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingLeft: 14, paddingRight: 11, gap: 8, paddingBottom: 32 },
  title: { fontSize: size.title, paddingBottom: 4 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontSize: size.large },
  author: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 4, paddingRight: 12 },
  body: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
