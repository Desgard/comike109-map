import { Tabs } from 'expo-router';
import { type ColorValue, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/pixel';
import { FONT, size, theme } from '../../theme';

const icon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return (
      <View style={[styles.icon, focused && styles.focused]}>
        <Icon name={name} size={24} color={focused ? theme.ink : (color as string)} />
      </View>
    );
  };

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.ink,
        tabBarInactiveTintColor: theme.sub,
        tabBarStyle: { backgroundColor: theme.card, borderTopWidth: 3, borderTopColor: theme.ink, height: 66 + insets.bottom, paddingTop: 5 },
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: { fontFamily: FONT, fontSize: size.small, fontWeight: '400', marginTop: 4 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: '展台', tabBarIcon: icon('shop') }} />
      <Tabs.Screen name="map" options={{ title: '地图', tabBarIcon: icon('map') }} />
      <Tabs.Screen name="favorites" options={{ title: '收藏', tabBarIcon: icon('heartFill') }} />
      <Tabs.Screen name="info" options={{ title: '资料', tabBarIcon: icon('book') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 46, height: 30, alignItems: 'center', justifyContent: 'center' },
  focused: { backgroundColor: theme.pink, borderWidth: 2, borderColor: theme.ink },
});
