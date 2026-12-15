// 设备朝向(真北,度)。用 expo-sensors 的磁力计 + 加速度计做倾斜补偿:两个平台都不弹权限、不碰定位。
// active 为 false(离开「当前位置」Tab)或 App 不在前台时取消订阅,原生侧随之停止传感器。
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { magneticHeading, smoothAngle, trueHeading, upFromAccelerometer } from '../lib/nav';

export type HeadingState =
  | { status: 'waiting' | 'off' }
  /** heading 是平滑后的连续角,可能超出 0–360,直接用于 rotate */
  | { status: 'on'; heading: number };

/** 这么久没有读数就当作没有指南针,界面降级为北朝上 */
const TIMEOUT_MS = 2500;
const INTERVAL_MS = 80;

export function useHeading(active: boolean): HeadingState {
  const [state, setState] = useState<HeadingState>({ status: 'waiting' });
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  const running = active && foreground;
  useEffect(() => {
    if (!running) return;
    // 旧安装包(没编进 expo-sensors)也可能跑到这份 JS,先探一下原生模块再 require
    if (!requireOptionalNativeModule('ExponentMagnetometer') || !requireOptionalNativeModule('ExponentAccelerometer')) {
      setState({ status: 'off' });
      return;
    }
    const subs: { remove: () => void }[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const { Accelerometer, Magnetometer } = require('expo-sensors') as typeof import('expo-sensors');
      let up: { x: number; y: number; z: number } | null = null;
      let heading: number | null = null;
      const giveUp = () => setState({ status: 'off' });
      timer = setTimeout(giveUp, TIMEOUT_MS);
      Accelerometer.setUpdateInterval(INTERVAL_MS);
      Magnetometer.setUpdateInterval(INTERVAL_MS);
      subs.push(
        Accelerometer.addListener((a) => {
          const next = upFromAccelerometer(a, Platform.OS);
          // 低通,滤掉走路时的晃动
          up = up ? { x: up.x + (next.x - up.x) * 0.2, y: up.y + (next.y - up.y) * 0.2, z: up.z + (next.z - up.z) * 0.2 } : next;
        }),
        Magnetometer.addListener((m) => {
          if (!up || (!m.x && !m.y && !m.z)) return;
          const mag = magneticHeading(up, m);
          if (mag === null) return;
          clearTimeout(timer);
          heading = smoothAngle(heading, trueHeading(mag), 0.25);
          setState({ status: 'on', heading });
        }),
      );
    } catch {
      setState({ status: 'off' });
    }
    return () => {
      clearTimeout(timer);
      for (const s of subs) s.remove();
      setState({ status: 'waiting' });
    };
  }, [running]);

  return state;
}
