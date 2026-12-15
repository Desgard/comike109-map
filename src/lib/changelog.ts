// 「更新历史」的数据:随包(也随热更新)的 src/data/changelog.json。新版本怎么加一条见 docs/changelog.md。
import data from '../data/changelog.json';
import { compareVersions } from './update';
import type { Lang } from './i18n';

export interface ChangelogEntry {
  version: string;
  /** 发布日期(日本时间)YYYY-MM-DD;draft 条目可为空 */
  date: string;
  /** 还没发布:不在 App 里显示 */
  draft?: boolean;
  notes: Record<Lang, string[]>;
}

export const changelog: ChangelogEntry[] = data;

/** 已发布的版本,新的在前 */
export const releasedVersions = (entries: ChangelogEntry[] = changelog): ChangelogEntry[] =>
  entries.filter((e) => !e.draft).sort((a, b) => compareVersions(b.version, a.version));
