// 同人摊位的品书(お品書き):数据备注里登记了就给出链接,没有就说明暂无。
import { StyleSheet, View } from 'react-native';
import { circleMenus } from '../lib/notes';
import type { EventRecord } from '../lib/types';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { LinkButton } from './ui';
import { useI18n } from '../state/lang';

export function CircleMenu({ event }: { event: EventRecord }) {
  const { t } = useI18n();
  const menus = circleMenus(event);
  return (
    <View style={styles.box}>
      <Txt>{t.menuTitle}</Txt>
      {menus.length ? (
        <View style={styles.links}>
          {menus.map(([name, url]) => <LinkButton key={url} label={`${t.menuOpen} · ${name}`} url={url} />)}
        </View>
      ) : (
        <Txt style={styles.sub}>{t.menuNone}</Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6, padding: 8, borderWidth: 2, borderColor: theme.sunken, backgroundColor: theme.bg },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sub: { color: theme.sub, fontSize: size.small },
});
