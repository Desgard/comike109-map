// 收藏只存本机:展台和 Coser 分开记。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { parseSessions, pruneSessions, serializeSessions, toggleSession } from '../lib/agenda';
import type { Place } from '../lib/types';
import { parseSavedCosers, type SavedCoser, toggleCoser } from '../lib/favorites';

const KEY = 'favorites.v1';
const COSER_KEY = 'favoriteCosers.v1';
const SESSION_KEY = 'favoriteEvents.v1';
const Context = createContext<{
  ids: ReadonlySet<string>;
  toggle: (id: string) => void;
  cosers: readonly SavedCoser[];
  toggleCoser: (coser: SavedCoser) => void;
  /** 收藏的单个场次(事件 id|时段) */
  sessions: ReadonlySet<string>;
  toggleSession: (key: string) => void;
  pruneSessions: (places: readonly Place[]) => void;
} | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [cosers, setCosers] = useState<readonly SavedCoser[]>([]);
  const [sessions, setSessions] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(KEY).then((text) => text && setIds(new Set(JSON.parse(text) as string[]))),
      AsyncStorage.getItem(COSER_KEY).then((text) => setCosers(parseSavedCosers(text))),
      // 合并而不是覆盖:读取期间用户已点的收藏不丢
      AsyncStorage.getItem(SESSION_KEY).then((text) => setSessions((now) => new Set([...parseSessions(text), ...now]))),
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

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(SESSION_KEY, serializeSessions(sessions)).catch(() => {});
  }, [sessions, loaded]);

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

  const flipSession = useCallback((key: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSessions((prev) => toggleSession(prev, key));
  }, []);
  const prune = useCallback((places: readonly Place[]) => {
    if (!places.length) return;
    setSessions((now) => {
      const next = pruneSessions(now, places);
      return next.size === now.size ? now : next;
    });
  }, []);

  return <Context.Provider value={{ ids, toggle, cosers, toggleCoser: flipCoser, sessions, toggleSession: flipSession, pruneSessions: prune }}>{children}</Context.Provider>;
}

export const useFavorites = () => useContext(Context)!;
