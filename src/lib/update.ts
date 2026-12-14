// 从 GitHub 最新 Release 里认出新版 APK。纯函数。
// 约定:附件名是 c109-map-<版本>.apk(scripts/build-apk.sh 生成的就是这个名字)。

export const RELEASES_PAGE = 'https://github.com/Desgard/comike109-map/releases/latest';
export const LATEST_API = 'https://api.github.com/repos/Desgard/comike109-map/releases/latest';
const DOWNLOAD_PREFIX = 'https://github.com/Desgard/comike109-map/releases/download/';

export interface Release {
  version: string;
  url: string;
  size: number;
  notes: string;
}

export function parseRelease(input: unknown): Release | null {
  const r = input as { draft?: unknown; prerelease?: unknown; body?: unknown; assets?: unknown } | null;
  if (!r || r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  for (const a of r.assets as { name?: unknown; size?: unknown; browser_download_url?: unknown }[]) {
    const version = /^c109-map-(\d+\.\d+\.\d+)\.apk$/.exec(String(a?.name))?.[1];
    const url = String(a?.browser_download_url);
    if (!version || !url.startsWith(DOWNLOAD_PREFIX) || typeof a.size !== 'number' || a.size <= 0) continue;
    return { version, url, size: a.size, notes: typeof r.body === 'string' ? r.body : '' };
  }
  return null;
}

export function isNewerVersion(next: string, current: string): boolean {
  const a = next.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}
