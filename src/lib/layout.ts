// 折叠屏展开或横屏时改用左右分栏。
import * as Device from 'expo-device';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useIsDuo() {
  const screen = useWindowDimensions();
  // 模拟器的 modelId 是宿主架构，按 Duo 两块屏幕的点尺寸识别。
  const short = Math.min(screen.width, screen.height);
  const long = Math.max(screen.width, screen.height);
  const simulator = !Device.isDevice && ((short === 466 && long === 678) || (short === 669 && long === 951));
  return Platform.OS === 'ios' && (Device.modelId === 'iPhone19,4' || simulator);
}

export function useLayout() {
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = screen.width - insets.left - insets.right;
  return { width, height: screen.height, wide: width >= 650 && width > screen.height };
}
