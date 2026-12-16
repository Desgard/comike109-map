// Coser 本人公告的在摊时段 + 原帖链接。没有数据时整块不渲染。
import { StyleSheet, View } from 'react-native';
import { boothPresence, presenceText } from '../lib/presence';
import type { EventRecord } from '../lib/types';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { LinkButton } from './ui';

export function BoothPresence({ event, day }: { event: EventRecord; day: string }) {
  const { t } = useI18n();
  const list = boothPresence(event, day);
  if (!list.length) return null;
  return (
    <View style={styles.box}>
      <Txt style={styles.title}>{t.presence.title}</Txt>
      {list.map((p) => {
        const text = presenceText(p, t.presence);
        return <Txt key={text} style={styles.time}>{text} (JST)</Txt>;
      })}
      <Txt style={styles.note}>{t.presence.note}</Txt>
      <View style={{ flexDirection: 'row' }}>
        <LinkButton label={t.presence.link} url={event.source} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 5, padding: 8, backgroundColor: '#FFF3CF', borderWidth: 2, borderColor: theme.star },
  title: { fontSize: size.small, color: theme.free },
  time: { color: theme.ink, lineHeight: 22 },
  note: { fontSize: size.small, color: theme.sub, lineHeight: 20 },
});
