// 企业展台详情里的「官方品书与现场商品」,默认收起;展开才加载商品图。
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { type EnterpriseGood, goodsPictures } from '../lib/goods';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Icon, Txt } from './pixel';
import { Photo } from './RemoteImage';
import { Card, LinkButton } from './ui';

export function GoodsSection({ goods }: { goods: EnterpriseGood[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} style={styles.head} onPress={() => setOpen(!open)}>
        <Txt style={styles.title}>{t.goods.title}</Txt>
        <Icon name={open ? 'up' : 'down'} size={20} color={theme.sub} />
      </Pressable>
      {goods.map((g) => (
        <View key={g.id} style={styles.item}>
          <Txt style={styles.name}>{g.title}</Txt>
          {open ? (
            <>
              {g.notes ? <Txt style={styles.notes}>{g.notes}</Txt> : null}
              {goodsPictures(g.id).length ? (
                <View style={styles.gallery}>
                  {goodsPictures(g.id).map(([caption, url]) => <Photo key={url} url={url} caption={caption} source={g.source} />)}
                </View>
              ) : null}
            </>
          ) : null}
          <View style={styles.links}>
            <LinkButton label={t.goods.link} url={g.source} />
          </View>
        </View>
      ))}
      {open ? <Txt style={styles.notes}>{t.goods.note}</Txt> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  title: { flex: 1, fontSize: size.large, color: theme.free },
  item: { gap: 7, padding: 8, borderWidth: 2, borderColor: theme.sunken, backgroundColor: theme.bg },
  name: { lineHeight: 22 },
  notes: { color: theme.sub, fontSize: size.small, lineHeight: 22 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
