// 收藏页日程的本机偏好:筛选档位、被隐藏的演出。读写失败一律静默。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { type AgendaFilter, type AgendaGroup, DEFAULT_AGENDA_FILTER, hideEntry, parseAgendaFilter, parseHidden, pruneHidden, revealGroup, serializeHidden } from '../lib/agenda';
import type { Place } from '../lib/types';

const FILTER_KEY = 'agendaFilter.v1';
// 旧版 agendaHidden.v1 是整条记录粒度,与新的时段键不兼容:不再读取,直接忽略(不迁移,旧的隐藏会恢复显示)
const HIDDEN_KEY = 'agendaHiddenSlots.v1';

export function useAgendaPrefs(places: Place[]) {
  const [filter, setFilterState] = useState<AgendaFilter>(DEFAULT_AGENDA_FILTER);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(FILTER_KEY).then((text) => setFilterState(parseAgendaFilter(text))),
      // 合并而不是覆盖:读取期间用户已点的隐藏不丢
      AsyncStorage.getItem(HIDDEN_KEY).then((text) => setHidden((now) => new Set([...parseHidden(text), ...now]))),
    ])
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(HIDDEN_KEY, serializeHidden(hidden)).catch(() => {});
  }, [hidden, loaded]);

  // 数据更新后已不存在的演出不要越攒越多(取消收藏的不清,重新收藏仍然隐藏)
  useEffect(() => {
    if (!loaded || !places.length) return;
    setHidden((now) => {
      const next = pruneHidden(now, places);
      return next.size === now.size ? now : next;
    });
  }, [loaded, places]);

  const setFilter = useCallback((value: AgendaFilter) => {
    setFilterState(value);
    AsyncStorage.setItem(FILTER_KEY, value).catch(() => {});
  }, []);
  const hide = useCallback((key: string) => setHidden((now) => hideEntry(now, key)), []);
  const reveal = useCallback((group: Pick<AgendaGroup, 'entries'>) => setHidden((now) => revealGroup(now, group)), []);

  return { filter, setFilter, hidden, hide, reveal };
}
