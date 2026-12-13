// 列表和地图共用同一套筛选条件。
import { createContext, type ReactNode, useContext, useState } from 'react';
import type { Filters } from '../lib/model';

const Context = createContext<{ filters: Filters; setFilters: (patch: Partial<Filters>) => void } | null>(null);
const initial: Filters = { day: '', region: '', content: '', query: '' };

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, set] = useState(initial);
  const setFilters = (patch: Partial<Filters>) => set((f) => ({ ...f, ...patch }));
  return <Context.Provider value={{ filters, setFilters }}>{children}</Context.Provider>;
}

export const useFilters = () => useContext(Context)!;
