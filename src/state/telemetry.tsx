// Firebase:匿名崩溃报告(Crashlytics)和使用统计(Analytics),用户同意后才采集。
// firebase.json 里把自动采集默认关掉,这里按本机记下的选择打开;关广告 ID 等开关也在那个文件。
// SDK 只在本机排队、联网后再发,不影响离线使用;任何失败都忽略。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAnalytics, logEvent, resetAnalyticsData, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { deleteUnsentReports, getCrashlytics, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';
import { useSegments } from 'expo-router';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { setCrashlyticsSdkEnabled } from '../../modules/crash-consent';
import { screenName } from '../lib/screens';

const KEY = 'consent.v1';

// 取一次实例就会接管 JS 的未捕获异常,让崩溃报告带上 JS 堆栈。
try {
  getCrashlytics();
} catch {}

const quietly = async (run: () => unknown) => {
  try {
    await run();
  } catch {}
};

async function apply(granted: boolean) {
  await quietly(() => setAnalyticsCollectionEnabled(getAnalytics(), granted));
  await quietly(() => setCrashlyticsCollectionEnabled(getCrashlytics(), granted));
  await quietly(() => setCrashlyticsSdkEnabled(granted));
  // 没同意期间留在本机的崩溃记录直接删掉,免得以后开启时被补发。
  if (!granted) await quietly(() => deleteUnsentReports(getCrashlytics()));
}

interface ConsentValue {
  /** undefined:还在读本机记录;null:还没问过 */
  consent: boolean | null | undefined;
  setConsent: (granted: boolean) => void;
}

const Context = createContext<ConsentValue | null>(null);

export function TelemetryProvider({ children }: { children: ReactNode }) {
  const [consent, set] = useState<boolean | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then(async (saved) => {
        await apply(saved === 'yes');
        set(saved === 'yes' ? true : saved === 'no' ? false : null);
      });
  }, []);

  const setConsent = useCallback(
    (granted: boolean) => {
      if (granted === consent) return;
      set(granted);
      AsyncStorage.setItem(KEY, granted ? 'yes' : 'no').catch(() => {});
      apply(granted).then(() => {
        // 撤回同意时顺便清掉统计用的随机标识
        if (!granted && consent) quietly(() => resetAnalyticsData(getAnalytics()));
      });
    },
    [consent],
  );

  const screen = screenName(useSegments());
  useEffect(() => {
    if (!consent || !screen) return;
    // 排在上面的原生开启调用之后
    quietly(() => logEvent(getAnalytics(), 'screen_view', { screen_name: screen, screen_class: screen }));
  }, [consent, screen]);

  return <Context.Provider value={{ consent, setConsent }}>{children}</Context.Provider>;
}

export const useConsent = () => useContext(Context)!;
