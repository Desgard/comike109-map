// 检查更新:先查 GitHub 最新 Release(Android 下载 APK 交给系统安装器,iOS 打开 TestFlight),
// 没有新安装包再查 expo-updates 热更新。
// 签名不同的包系统会拒绝覆盖安装,收藏等数据随覆盖安装保留。
import * as Application from 'expo-application';
import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Updates from 'expo-updates';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { openUrl } from '../components/ui';
import { checkForUpdates, isNewerRelease, LATEST_API, parseRelease, parseTagRelease, type Release } from '../lib/update';

export type UpdateStatus =
  | 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'
  | 'restart' | 'hotFailed' | 'majorFailed' | 'checkFailed';

interface UpdateValue {
  current: string;
  status: UpdateStatus;
  release: Release | null;
  /** 下载进度 0~100 */
  percent: number;
  check: () => Promise<void>;
  /** Android:下载(已下过则直接)打开系统安装界面;iOS:打开 TestFlight */
  install: () => Promise<void>;
  /** 「稍后」:收起重启提示,更新留到下次冷启动生效 */
  later: () => void;
  restart: () => Promise<void>;
}

const Context = createContext<UpdateValue | null>(null);
const android = Platform.OS === 'android';
const current = Application.nativeApplicationVersion ?? '';

async function fetchMajor(): Promise<Release | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(LATEST_API, { signal: controller.signal, headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const next = (android ? parseRelease : parseTagRelease)(await res.json());
    return next && isNewerRelease(next, current, Application.nativeBuildVersion) ? next : null;
  } finally {
    clearTimeout(timer);
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function fetchHot(): Promise<boolean> {
  const found = await withTimeout(Updates.checkForUpdateAsync(), 20_000);
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  // isNew 为 false 也算:这次查到的更新此前已经被后台下载好了
  await withTimeout(Updates.fetchUpdateAsync(), 120_000);
  return true;
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [release, setRelease] = useState<Release | null>(null);
  const [percent, setPercent] = useState(0);
  const apk = useRef<File | null>(null);
  const busy = useRef(false);

  // 启动时的自动检查:只在 Android 查安装包,失败或没有新版都不打扰。
  // (热更新由原生层启动时自己查;iOS 的 TestFlight 可能晚于 GitHub,不在首页主动提示。)
  useEffect(() => {
    if (!android) return;
    fetchMajor()
      .then((next) => {
        if (!next) return;
        setRelease(next);
        setStatus((s) => (s === 'idle' ? 'available' : s));
      })
      .catch(() => {});
  }, []);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus('checking');
    try {
      const result = await checkForUpdates({ major: fetchMajor, hot: __DEV__ || !Updates.isEnabled ? null : fetchHot });
      if (result.kind === 'major') {
        setRelease(result.release);
        setStatus('available');
      } else {
        // 查不到安装包信息时,保留之前已经发现的新版
        if (result.kind === 'latest' || result.kind === 'hotFailed') setRelease(null);
        setStatus(result.kind === 'failed' ? 'checkFailed' : result.kind);
      }
    } finally {
      busy.current = false;
    }
  }, []);

  const later = useCallback(() => setStatus('idle'), []);
  const restart = useCallback(() => Updates.reloadAsync().catch(() => setStatus('checkFailed')), []);

  const install = useCallback(async () => {
    if (!release || busy.current) return;
    if (!android) return void openUrl(release.url);
    busy.current = true;
    try {
      if (!apk.current?.exists || apk.current.size !== release.size) {
        setStatus('downloading');
        setPercent(0);
        const dir = new Directory(Paths.cache, 'update');
        // 清掉上次留下的安装包
        if (dir.exists) dir.delete();
        dir.create();
        const file = await File.downloadFileAsync(release.url, new File(dir, `c109-map-${release.version}.apk`), {
          onProgress: ({ bytesWritten }) => setPercent(Math.min(100, Math.floor((bytesWritten / release.size) * 100))),
        });
        if (file.size !== release.size) throw new Error('下载不完整');
        apk.current = file;
      }
      setStatus('ready');
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: apk.current!.contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      });
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  }, [release]);

  return <Context.Provider value={{ current, status, release, percent, check, install, later, restart }}>{children}</Context.Provider>;
}

export const useUpdate = () => useContext(Context)!;
