// Coser 的国籍标签和 X 粉丝数小标签。名单、资料页、地图里的资料预览共用。
import { StyleSheet, View } from 'react-native';
import { followerCount, formatFollowers, hasXAccount, nationalityOf, type Profile, accountsFor } from '../lib/profiles';
import { size, theme } from '../theme';
import { Txt } from './pixel';
import { Tag } from './ui';
import { useI18n } from '../state/lang';

/** 已核实的国籍写国名;没有依据的写「国籍未核实」(不默认成日本) */
export function NationalityTag({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const n = nationalityOf(profile);
  return n ? <Tag label={t.country(n.name)} color={theme.other} /> : <Tag label={t.nationalityUnknown} color={theme.sub} />;
}

/** 同一个人粉丝最多的 X 账号;有 X 账号但没有记录写「暂缺」;没绑 X 就不显示 */
export function followerSummary(profile: Profile): { count: number; approx: boolean } | null | undefined {
  if (!hasXAccount(profile)) return undefined;
  const known = accountsFor(profile)
    .map(followerCount)
    .filter((n): n is number => Number.isInteger(n))
    .sort((a, b) => Math.abs(b) - Math.abs(a));
  return known.length ? { count: Math.abs(known[0]), approx: known[0] < 0 } : null;
}

export function FollowerChip({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const s = followerSummary(profile);
  if (s === undefined) return null;
  return (
    <View style={[styles.chip, s === null && { borderStyle: 'dashed' }]} accessibilityLabel={s ? t.xFollowers(formatFollowers(s.count), s.approx) : t.xFollowersMissing}>
      <Txt style={styles.chipText}>{s ? t.xChip(formatFollowers(s.count), s.approx) : t.xChipMissing}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 6, paddingVertical: 2, borderWidth: 2, borderColor: theme.ink, backgroundColor: theme.card },
  chipText: { fontSize: size.small, color: theme.ink },
});
