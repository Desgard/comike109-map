// App 内更新(仅 Android):查 GitHub 最新 Release,下载 APK,交给系统安装器。
// 签名不同的包系统会拒绝覆盖安装,收藏等数据随覆盖安装保留。
import * as Application from 'expo-application';
import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { isNewerVersion, LATEST_API, parseRelease, type Release } from '../lib/update';

export type UpdateStatus = 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';

interface UpdateValue {
  supported: boolean;
  current: string;
  status: UpdateStatus;
  release: Release | null;
  /** 下载进度 0~100 */
  percent: number;
  check: () => Promise<void>;
  /** 下载(已下过则直接)打开系统安装界面 */
  install: () => Promise<void>;
}

const Context = createContext<UpdateValue | null>(null);
const supported = Platform.OS === 'android';
const current = Application.nativeApplicationVersion ?? '';

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [release, setRelease] = useState<Release | null>(null);
  const [percent, setPercent] = useState(0);
  const apk = useRef<File | null>(null);
  const busy = useRef(false);

  // quiet:启动时的自动检查,失败或没有新版都不打扰
  const run = useCallback(async (quiet: boolean) => {
    if (!supported || busy.current) return;
    busy.current = true;
    if (!quiet) setStatus('checking');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(LATEST_API, { signal: controller.signal, headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = parseRelease(await res.json());
      if (next && isNewerVersion(next.version, current)) {
        setRelease(next);
        setStatus('available');
      } else if (!quiet) setStatus('latest');
    } catch {
      if (!quiet) setStatus('error');
    } finally {
      clearTimeout(timer);
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    run(true);
  }, [run]);

  const check = useCallback(() => run(false), [run]);

  const install = useCallback(async () => {
    if (!release || busy.current) return;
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

  return <Context.Provider value={{ supported, current, status, release, percent, check, install }}>{children}</Context.Provider>;
}

export const useUpdate = () => useContext(Context)!;
