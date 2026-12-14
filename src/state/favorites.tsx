// 收藏只存本机:展台和 Coser 分开记。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { parseSavedCosers, type SavedCoser, toggleCoser } from '../lib/favorites';

const KEY = 'favorites.v1';
const COSER_KEY = 'favoriteCosers.v1';
const Context = createContext<{
  ids: ReadonlySet<string>;
  toggle: (id: string) => void;
  cosers: readonly SavedCoser[];
  toggleCoser: (coser: SavedCoser) => void;
} | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [cosers, setCosers] = useState<readonly SavedCoser[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(KEY).then((text) => text && setIds(new Set(JSON.parse(text) as string[]))),
      AsyncStorage.getItem(COSER_KEY).then((text) => setCosers(parseSavedCosers(text))),
    ])
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // 读完之前不写,避免用空集合盖掉已有收藏
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify([...ids])).catch(() => {});
  }, [ids, loaded]);
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(COSER_KEY, JSON.stringify(cosers)).catch(() => {});
  }, [cosers, loaded]);

  const toggle = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const flipCoser = useCallback((coser: SavedCoser) => {
    Haptics.selectionAsync().catch(() => {});
    setCosers((prev) => toggleCoser(prev, coser));
  }, []);

  return <Context.Provider value={{ ids, toggle, cosers, toggleCoser: flipCoser }}>{children}</Context.Provider>;
}

export const useFavorites = () => useContext(Context)!;
