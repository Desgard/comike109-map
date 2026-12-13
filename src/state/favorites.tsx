import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'favorites.v1';
const Context = createContext<{ ids: ReadonlySet<string>; toggle: (id: string) => void } | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((text) => text && setIds(new Set(JSON.parse(text) as string[])))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // 读完之前不写,避免用空集合盖掉已有收藏
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify([...ids])).catch(() => {});
  }, [ids, loaded]);

  const toggle = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  return <Context.Provider value={{ ids, toggle }}>{children}</Context.Provider>;
}

export const useFavorites = () => useContext(Context)!;
