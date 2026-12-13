// 折叠屏展开或横屏时改用左右分栏。
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useLayout() {
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = screen.width - insets.left - insets.right;
  return { width, height: screen.height, wide: width >= 650 && width > screen.height };
}
