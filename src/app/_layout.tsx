import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DataProvider } from '../state/data';
import { FavoritesProvider } from '../state/favorites';
import { FiltersProvider } from '../state/filters';
import { theme } from '../theme';

const navigation = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: theme.bg, card: theme.card, text: theme.ink, border: theme.ink, primary: theme.accent },
};

export default function RootLayout() {
  // iPhone Duo 的状态胶囊在屏幕侧边(左右安全区),这里统一内缩;各页面只管上下
  const insets = useSafeAreaInsets();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg, paddingLeft: insets.left, paddingRight: insets.right }}>
      <ThemeProvider value={navigation}>
        <DataProvider>
          <FavoritesProvider>
            <FiltersProvider>
              <Stack screenOptions={{ headerShown: false }} />
              <StatusBar style="dark" />
            </FiltersProvider>
          </FavoritesProvider>
        </DataProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
