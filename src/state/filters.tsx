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
const SORT_KEY = 'sort.v1';

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, set] = useState(initial);
  const setFilters = (patch: Partial<Filters>) => set((f) => ({ ...f, ...patch }));
  const [sort, setSortState] = useState<Sort>({ booth: 'default', cos: 'az', roster: 'az' });
  useEffect(() => {
    AsyncStorage.getItem(SORT_KEY)
      .then((text) => text && setSortState((s) => ({ ...s, ...(JSON.parse(text) as Partial<Sort>) })))
      .catch(() => {});
  }, []);
  const setSort = (patch: Partial<Sort>) => {
    const next = { ...sort, ...patch };
    setSortState(next);
    AsyncStorage.setItem(SORT_KEY, JSON.stringify(next)).catch(() => {});
  };
  return <Context.Provider value={{ filters, setFilters, sort, setSort }}>{children}</Context.Provider>;
}

export const useFilters = () => useContext(Context)!;
