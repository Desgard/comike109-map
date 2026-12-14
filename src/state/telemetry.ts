// Firebase:匿名崩溃报告(Crashlytics)和使用统计(Analytics)。关广告 ID 等开关在 firebase.json。
// SDK 只在本机排队、联网后再发,不影响离线使用;任何失败都忽略。
import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import { getCrashlytics } from '@react-native-firebase/crashlytics';
import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { screenName } from '../lib/screens';

// 取一次实例就会接管 JS 的未捕获异常,让崩溃报告带上 JS 堆栈。
try {
  getCrashlytics();
} catch {}

export function useScreenTracking() {
  const screen = screenName(useSegments());
  useEffect(() => {
    if (!screen) return;
    try {
      Promise.resolve(logEvent(getAnalytics(), 'screen_view', { screen_name: screen, screen_class: screen })).catch(() => {});
    } catch {}
  }, [screen]);
}
