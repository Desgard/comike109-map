// 列表和地图共用同一套筛选条件;排序方式记在本机。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import type { Filters } from '../lib/model';
import type { RosterSort } from '../lib/directory';
import type { BoothSort, CosSort } from '../lib/search';

interface Sort {
  booth: BoothSort;
  cos: CosSort;
  /** Coser 名单还多一个按 X 粉丝数 */
  roster: RosterSort;
}
interface FiltersValue {
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
  sort: Sort;
  setSort: (patch: Partial<Sort>) => void;
}

const Context = createContext<FiltersValue | null>(null);
const initial: Filters = { day: '', region: '', content: '', query: '' };
const SORT_KEY = 'sort.v2';
// v1 的默认值是 booth:'default'(按馆)、cos:'az';新默认改了含义,旧存档里的 cos:'az' 视为未选过,迁到 'followers'
const LEGACY_KEY = 'sort.v1';

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, set] = useState(initial);
  const setFilters = (patch: Partial<Filters>) => set((f) => ({ ...f, ...patch }));
  const [sort, setSortState] = useState<Sort>({ booth: 'default', cos: 'followers', roster: 'az' });
  useEffect(() => {
    (async () => {
      const text = await AsyncStorage.getItem(SORT_KEY);
      if (text) return setSortState((s) => ({ ...s, ...(JSON.parse(text) as Partial<Sort>) }));
      const old = await AsyncStorage.getItem(LEGACY_KEY);
      if (!old) return;
      const saved = JSON.parse(old) as Partial<Sort>;
      // 明确选过的 kana 等保留;旧默认 'az' 迁到新默认
      const next = { ...saved, cos: saved.cos === 'az' ? 'followers' : saved.cos } as Partial<Sort>;
      setSortState((s) => ({ ...s, ...next }));
      AsyncStorage.setItem(SORT_KEY, JSON.stringify(next)).catch(() => {});
    })().catch(() => {});
  }, []);
  const setSort = (patch: Partial<Sort>) => {
    const next = { ...sort, ...patch };
    setSortState(next);
    AsyncStorage.setItem(SORT_KEY, JSON.stringify(next)).catch(() => {});
  };
  return <Context.Provider value={{ filters, setFilters, sort, setSort }}>{children}</Context.Provider>;
}

export const useFilters = () => useContext(Context)!;
