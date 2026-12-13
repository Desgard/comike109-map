// iPhone Duo 的系统标签栏要求页面容器铺到屏幕边缘,所以左右避让改由各页面自己做。
// 其他设备仍由根布局统一内缩,这里原样返回。
import { type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { useIsDuo } from '../lib/layout';
import { theme } from '../theme';

export function Sides({ children, edges = ['left', 'right', 'bottom'] }: { children: ReactNode; edges?: Edge[] }) {
  const duo = useIsDuo();
  const { width, height } = useWindowDimensions();
  if (!duo) return children;
  // 展开时顶部安全区为 0,留一点空避免左上角内容被屏幕圆角切掉。
  return <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: theme.bg, paddingTop: width > height ? 10 : 0 }}>{children}</SafeAreaView>;
}
