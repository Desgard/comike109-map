// 数据来源:内置快照 -> 本地缓存 -> 接口。任何一步失败都保留已有数据。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import cosersSnapshot from '../data/cosers.json';
import snapshot from '../data/snapshot.json';
import { acceptsCosers, type CircleLink, type CoserDirectory, parseCosers, sameCosers } from '../lib/cosers';
import { buildPlaces, isNewer, parseDataset } from '../lib/model';
import type { EnterpriseGood } from '../lib/goods';
import { bindDirectory } from '../lib/profiles';
import type { Dataset, Place } from '../lib/types';

const API = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/api/events';
const COSERS_API = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/api/cosers';
const CACHE_KEY = 'dataset.v1';
const COSERS_CACHE_KEY = 'cosers.v1';
/** 名录变动少,比 events 低频:最短间隔 10 分钟 */
const COSERS_MIN_MS = 600_000;
const POLL_MS = 90_000;
const TIMEOUT_MS = 20_000;
const bundled = parseDataset(snapshot);
const bundledCosers = parseCosers(cosersSnapshot);
const noCircles: CircleLink[] = [];
const noGoods: EnterpriseGood[] = [];

export type Origin = 'bundled' | 'cache' | 'network';

interface DataValue {
  data: Dataset;
  places: Place[];
  /** 同人摊位关联(X 账号、Coser 相关、品书);接口没带时用内置的 */
  circles: CircleLink[];
  /** 企业展台品书与现场商品;接口或缓存没带时用内置的 */
  goods: EnterpriseGood[];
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
  const [cosers, setCosers] = useState<CoserDirectory>(bundledCosers);
  const currentCosers = useRef(bundledCosers);
  const cosersAt = useRef(0);

  /** 名录只在新数据通过校验、且不比当前旧时替换;失败一律保留上次成功的 */
  const acceptCosers = useCallback((next: CoserDirectory) => {
    if (!acceptsCosers(next, currentCosers.current) || sameCosers(next, currentCosers.current)) return false;
    currentCosers.current = next;
    setCosers(next);
    return true;
  }, []);

  const refreshCosers = useCallback(async () => {
    if (Date.now() - cosersAt.current < COSERS_MIN_MS) return;
    cosersAt.current = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(COSERS_API, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = parseCosers(await res.json());
      if (acceptCosers(next)) await AsyncStorage.setItem(COSERS_CACHE_KEY, JSON.stringify(next));
    } catch {
      cosersAt.current = 0; // 失败不占间隔,下次轮询再试;已有名录不动
    } finally {
      clearTimeout(timer);
    }
  }, [acceptCosers]);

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
        void refreshCosers();
        clearTimeout(timer);
        setRefreshing(false);
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, [accept, refreshCosers]);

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
    AsyncStorage.getItem(COSERS_CACHE_KEY)
      .then((text) => text && acceptCosers(parseCosers(JSON.parse(text))))
      .catch(() => {});
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : clearInterval(timer)));
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [accept, acceptCosers, refresh]);

  const places = useMemo(() => bindDirectory(buildPlaces(state.data.events), cosers), [state.data, cosers]);
  const circles = cosers.circles ?? bundledCosers.circles ?? noCircles;
  const goods = cosers.goods ?? bundledCosers.goods ?? noGoods;
  const value = { ...state, places, circles, goods, checkedAt, offline, refreshing, refresh };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useData = () => useContext(Context)!;

export const formatJst = (iso: string) => {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};
