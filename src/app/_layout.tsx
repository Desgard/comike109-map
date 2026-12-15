import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsDuo } from '../lib/layout';
import { CalendarProvider } from '../state/calendar';
import { DataProvider } from '../state/data';
import { FavoritesProvider } from '../state/favorites';
import { FiltersProvider } from '../state/filters';
import { MapStyleProvider } from '../state/mapStyle';
import { UpdateProvider } from '../state/update';
import { theme } from '../theme';
import { LangProvider } from '../state/lang';
import { TelemetryProvider } from '../state/telemetry';
import { ConsentDialog } from '../components/ConsentDialog';

const navigation = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: theme.bg, card: theme.card, text: theme.ink, border: theme.ink, primary: theme.accent },
};

export default function RootLayout() {
  // 横屏时左右安全区在这里统一内缩,各页面只管上下。
  // iPhone Duo 例外:系统要铺到屏幕边缘才会把标签栏放进右侧状态栏区域,见 components/Sides。
  const insets = useSafeAreaInsets();
  const duo = useIsDuo();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg, paddingLeft: duo ? 0 : insets.left, paddingRight: duo ? 0 : insets.right }}>
      <ThemeProvider value={navigation}>
        <LangProvider>
        <TelemetryProvider>
        <DataProvider>
          <FavoritesProvider>
            <CalendarProvider>
            <FiltersProvider>
            <MapStyleProvider>
              <UpdateProvider>
                <Stack screenOptions={{ headerShown: false }} />
                <StatusBar style="dark" />
              </UpdateProvider>
            </MapStyleProvider>
            </FiltersProvider>
            </CalendarProvider>
          </FavoritesProvider>
        </DataProvider>
        <ConsentDialog />
        </TelemetryProvider>
        </LangProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
