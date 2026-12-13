// 数据来源:内置快照 -> 本地缓存 -> 接口。任何一步失败都保留已有数据。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import snapshot from '../data/snapshot.json';
import { buildPlaces, isNewer, parseDataset } from '../lib/model';
import type { Dataset, Place } from '../lib/types';

const API = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/api/events';
const CACHE_KEY = 'dataset.v1';
const POLL_MS = 90_000;
const TIMEOUT_MS = 20_000;
const bundled = parseDataset(snapshot);

export type Origin = 'bundled' | 'cache' | 'network';

interface DataValue {
  data: Dataset;
  places: Place[];
  origin: Origin;
  /** 本次启动最后一次成功连上接口的时间 */
  checkedAt: number | null;
  offline: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

const Context = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ data: Dataset; origin: Origin }>({ data: bundled, origin: 'bundled' });
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const current = useRef(bundled);

  const accept = useCallback((data: Dataset, origin: Origin) => {
    if (!isNewer(data, current.current)) return false;
    current.current = data;
    setState({ data, origin });
    return true;
  }, []);

  const refresh = useCallback(() => {
    inFlight.current ??= (async () => {
      setRefreshing(true);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(API, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = parseDataset(await res.json());
        setCheckedAt(Date.now());
        setOffline(false);
        if (accept(next, 'network')) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        setOffline(true);
      } finally {
        clearTimeout(timer);
        setRefreshing(false);
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, [accept]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      refresh();
      timer = setInterval(refresh, POLL_MS);
    };
    AsyncStorage.getItem(CACHE_KEY)
      .then((text) => text && accept(parseDataset(JSON.parse(text)), 'cache'))
      .catch(() => {})
      .finally(start);
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : clearInterval(timer)));
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [accept, refresh]);

  const places = useMemo(() => buildPlaces(state.data.events), [state.data]);
  const value = { ...state, places, checkedAt, offline, refreshing, refresh };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useData = () => useContext(Context)!;

export const formatJst = (iso: string) => {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};
