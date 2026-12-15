// Coser 的国籍标签和 X 粉丝数小标签。名单、资料页、地图里的资料预览共用。
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { FLAG_COLS, FLAG_ROWS, flagPaths } from '../lib/flags';
import { followerSummary, formatFollowers, nationalityOf, type Profile } from '../lib/profiles';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { Tag } from './ui';
import { useI18n } from '../state/lang';

/** 已核实的国籍显示一面像素旗(无障碍标签写国名);没有对应旗的退回国名文字;国籍未知不显示 */
export function NationalityTag({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const n = nationalityOf(profile);
  if (!n) return null;
  const paths = flagPaths(n.name);
  const label = t.country(n.name);
  if (!paths) return <Tag label={label} color={theme.other} />;
  const h = size.small;
  return (
    <View style={styles.flag} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={Math.round((h * FLAG_COLS) / FLAG_ROWS)} height={h} viewBox={`0 0 ${FLAG_COLS} ${FLAG_ROWS}`}>
        {paths.map(([fill, d]) => <Path key={fill} d={d} fill={fill} />)}
      </Svg>
    </View>
  );
}

export function FollowerChip({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const s = followerSummary(profile);
  if (!s) return null;
  return (
    <View style={styles.chip} accessibilityLabel={t.xFollowers(formatFollowers(s.count), s.approx)}>
      <Txt style={styles.chipText}>{t.xChip(formatFollowers(s.count), s.approx)}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  flag: { paddingHorizontal: 3, paddingVertical: 3, borderWidth: 2, borderColor: theme.ink, backgroundColor: theme.card, justifyContent: 'center' },
  chip: { paddingHorizontal: 6, paddingVertical: 2, borderWidth: 2, borderColor: theme.ink, backgroundColor: theme.card },
  chipText: { fontSize: size.small, color: theme.ink },
});
