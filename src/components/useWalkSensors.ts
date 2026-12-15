// 「开始前往」期间的传感器订阅:加速度计(计步 + 天顶方向)、磁力计(指南针)、陀螺仪(可选,转身更跟手)。
// 三者在两个平台都不弹运行时权限。active 为 false 或 App 不在前台时全部取消订阅,原生侧随之停止传感器。
// 读数只喂给 lib/pdr.ts 在内存里算,不存盘、不上报。
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { PDR } from '../data/pdrConfig';
import { type Hold, WalkTracker } from '../lib/pdr';
import type { HeadingState } from './useHeading';

export interface WalkSensors {
  heading: HeadingState;
  hold: Hold | null;
}

const idle: WalkSensors = { heading: { status: 'waiting' }, hold: 'starting' };

export function useWalkSensors(active: boolean, onSteps: (count: number, bearing: number) => void): WalkSensors {
  const [state, setState] = useState<WalkSensors>(idle);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);
  const report = useRef(onSteps);
  useEffect(() => {
    report.current = onSteps;
  }, [onSteps]);

  const running = active && foreground;
  useEffect(() => {
    if (!running) return;
    if (!requireOptionalNativeModule('ExponentMagnetometer') || !requireOptionalNativeModule('ExponentAccelerometer')) {
      setState({ heading: { status: 'off' }, hold: 'sensor' });
      return;
    }
    const subs: { remove: () => void }[] = [];
    let timer: ReturnType<typeof setInterval> | undefined;
    let live = true;
    let restore = () => {};
    try {
      const { Accelerometer, Gyroscope, Magnetometer } = require('expo-sensors') as typeof import('expo-sensors');
      const tracker = new WalkTracker(Platform.OS, Date.now());
      let shownAt = 0;
      const show = (now: number) => {
        if (!live || now - shownAt < PDR.uiIntervalMs) return;
        shownAt = now;
        const h = tracker.heading;
        setState({ heading: h === null ? { status: 'waiting' } : { status: 'on', heading: h }, hold: tracker.hold(now) });
      };
      Accelerometer.setUpdateInterval(PDR.accelIntervalMs);
      Magnetometer.setUpdateInterval(PDR.magIntervalMs);
      // 间隔是模块级的,停下时还给静态指南针用的值
      restore = () => Accelerometer.setUpdateInterval(PDR.magIntervalMs);
      subs.push(
        Accelerometer.addListener((a) => {
          if (!live) return;
          const steps = tracker.accel(Date.now(), a);
          if (steps && tracker.heading !== null) report.current(steps, tracker.heading);
        }),
        Magnetometer.addListener((m) => {
          if (!live) return;
          const now = Date.now();
          tracker.mag(now, m);
          show(now);
        }),
      );
      if (requireOptionalNativeModule('ExponentGyroscope')) {
        Gyroscope.setUpdateInterval(PDR.gyroIntervalMs);
        subs.push(
          Gyroscope.addListener((w) => {
            if (!live) return;
            tracker.gyro(w);
            show(Date.now());
          }),
        );
      }
      // 传感器整个没声音时也要能显示「读数异常」
      timer = setInterval(() => show(Date.now()), 500);
    } catch {
      setState({ heading: { status: 'off' }, hold: 'sensor' });
    }
    return () => {
      live = false;
      clearInterval(timer);
      for (const s of subs) s.remove();
      try {
        restore();
      } catch {}
      setState(idle);
    };
  }, [running]);

  return state;
}
