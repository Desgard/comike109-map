// 从 GitHub 最新 Release 里认出新版(Android 看 APK 附件,iOS 看标签),以及手动检查的顺序。纯函数。
// 约定:附件名是 c109-map-<版本>.apk(scripts/build-apk.sh 生成的就是这个名字,旧客户端只认它)。
// versionCode 写在附件的 label 里:「c109-map-<版本>.apk (versionCode <n>)」,用来认出同版本号的新构建。

export const RELEASES_PAGE = 'https://github.com/Desgard/comike109-map/releases/latest';
export const LATEST_API = 'https://api.github.com/repos/Desgard/comike109-map/releases/latest';
const DOWNLOAD_PREFIX = 'https://github.com/Desgard/comike109-map/releases/download/';

export interface Release {
  version: string;
  /** Android 附件 label 里的 versionCode;没写就没有 */
  versionCode?: number;
  url: string;
  size: number;
  notes: string;
}

export function parseRelease(input: unknown): Release | null {
  const r = input as { draft?: unknown; prerelease?: unknown; body?: unknown; assets?: unknown } | null;
  if (!r || r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  for (const a of r.assets as { name?: unknown; label?: unknown; size?: unknown; browser_download_url?: unknown }[]) {
    const version = /^c109-map-(\d+\.\d+\.\d+)\.apk$/.exec(String(a?.name))?.[1];
    const url = String(a?.browser_download_url);
    if (!version || !url.startsWith(DOWNLOAD_PREFIX) || typeof a.size !== 'number' || a.size <= 0) continue;
    const code = parseBuild(/\(versionCode (\d+)\)$/.exec(String(a.label))?.[1]);
    return { version, ...(code && { versionCode: code }), url, size: a.size, notes: typeof r.body === 'string' ? r.body : '' };
  }
  return null;
}

function parseBuild(v: string | null | undefined): number | undefined {
  const n = /^\d+$/.test(v ?? '') ? Number(v) : 0;
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

export const TESTFLIGHT_URL = 'https://testflight.apple.com/join/TmkU1mPW';

/** iOS:只看正式 Release 的标签 APPx.y.z(APP1.3 这类两段的旧编号和 App 版本号无关,不认)。 */
export function parseTagRelease(input: unknown): Release | null {
  const r = input as { draft?: unknown; prerelease?: unknown; body?: unknown; tag_name?: unknown } | null;
  if (!r || r.draft || r.prerelease) return null;
  const version = /^APP(\d+\.\d+\.\d+)$/.exec(String(r.tag_name))?.[1];
  return version ? { version, url: TESTFLIGHT_URL, size: 0, notes: typeof r.body === 'string' ? r.body : '' } : null;
}

function parseSemver(v: string) {
  const m = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(v.trim());
  return m ? { nums: [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)], pre: m[4]?.split('.') ?? [] } : null;
}

/** 语义化版本比较;认不出的版本号返回 0(不当作有新版)。 */
export function compareVersions(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i] ? 1 : -1;
  // 正式版高于同号的预发布版
  if (!a.pre.length || !b.pre.length) return Math.sign(b.pre.length - a.pre.length);
  for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
    const [x, y] = [a.pre[i], b.pre[i]];
    if (x === y) continue;
    const [nx, ny] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (nx && ny) return Math.sign(Number(x) - Number(y));
    if (nx !== ny) return nx ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return Math.sign(a.pre.length - b.pre.length);
}

export const isNewerVersion = (next: string, current: string): boolean => compareVersions(next, current) > 0;

/** 版本号更高,或版本号相同而 versionCode 更高。任一边的 versionCode 读不到就只比版本号。 */
export function isNewerRelease(release: Release, version: string, build: string | null): boolean {
  if (isNewerVersion(release.version, version)) return true;
  // compareVersions 认不出时也返回 0,所以要先确认本机版本号认得出
  if (!parseSemver(version) || compareVersions(release.version, version) !== 0) return false;
  const local = parseBuild(build);
  return !!local && !!release.versionCode && release.versionCode > local;
}

/** 提示里显示的新版名字:同版本号的新构建带上 versionCode。 */
export const releaseName = (release: Release, current: string): string =>
  release.versionCode && compareVersions(release.version, current) === 0 ? `${release.version} (${release.versionCode})` : release.version;

/** 热更新发布时间 → YYYYMMDDHHmm(设备本地时区);拿不到或无效返回空串。 */
export function formatUpdateTime(date: Date | null | undefined): string {
  if (!date || !(date.getTime() > 0)) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}${two(date.getHours())}${two(date.getMinutes())}`;
}

export type CheckResult =
  | { kind: 'major'; release: Release }
  /** 热更新已下载,等重启 */
  | { kind: 'restart' }
  | { kind: 'latest' }
  /** 安装包版本查到了(没有新版),热更新没查成 */
  | { kind: 'hotFailed' }
  /** 安装包版本没查成,热更新查了(没有) */
  | { kind: 'majorFailed' }
  | { kind: 'failed' };

export interface CheckDeps {
  /** 有新安装包返回它,没有返回 null,查不到抛错 */
  major: () => Promise<Release | null>;
  /** 有已下载的热更新返回 true,没有返回 false,失败抛错;开发构建或未启用 expo-updates 时传 null */
  hot: (() => Promise<boolean>) | null;
}

/** 手动检查的顺序:先查安装包,有新版就停;没有或查不到,再查热更新。 */
export async function checkForUpdates({ major, hot }: CheckDeps): Promise<CheckResult> {
  let majorOk = true;
  try {
    const release = await major();
    if (release) return { kind: 'major', release };
  } catch {
    majorOk = false;
  }
  if (!hot) return { kind: majorOk ? 'latest' : 'failed' };
  try {
    if (await hot()) return { kind: 'restart' };
  } catch {
    return { kind: majorOk ? 'hotFailed' : 'failed' };
  }
  return { kind: majorOk ? 'latest' : 'majorFailed' };
}
