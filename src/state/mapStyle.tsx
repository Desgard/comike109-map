// 地图显示风格(原版官方图 / 雷达图):各 Tab 共用一份,记在本机。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { MAP_STYLE_KEY, type MapStyle, parseMapStyle } from '../lib/radar';

const Context = createContext<{ style: MapStyle; radar: boolean; setStyle: (s: MapStyle) => void }>({ style: 'official', radar: false, setStyle: () => {} });

export function MapStyleProvider({ children }: { children: ReactNode }) {
  const [style, set] = useState<MapStyle>('official');
  useEffect(() => {
    AsyncStorage.getItem(MAP_STYLE_KEY).then((v) => set(parseMapStyle(v)), () => {});
  }, []);
  const value = useMemo(
    () => ({
      style,
      radar: style === 'radar',
      setStyle: (next: MapStyle) => {
        set(next);
        AsyncStorage.setItem(MAP_STYLE_KEY, next).catch(() => {});
      },
    }),
    [style],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useMapStyle = () => useContext(Context);
