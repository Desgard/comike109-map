import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DataProvider } from '../state/data';
import { FavoritesProvider } from '../state/favorites';
import { FiltersProvider } from '../state/filters';
import { theme } from '../theme';

const navigation = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: theme.bg, card: theme.card, text: theme.ink, border: theme.ink, primary: theme.accent },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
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
