// 把演出时段写进系统日历。纯本机:只调系统日历接口,不联网、不上传。
// 已添加的记录(时段 → 系统事件 id)和上次选的提醒时间存在本机。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar/legacy';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { type AddedMap, type CalendarEventDraft, DEFAULT_REMINDER, parseAdded, parseReminder, pickCalendar, type ReminderMinutes, withAdded, withoutAdded } from '../lib/calendar';

const ADDED_KEY = 'calendar.added.v1';
const REMINDER_KEY = 'calendar.reminder.v1';

export type AddOutcome =
  | { status: 'ok'; added: number; failed: number }
  | { status: 'denied'; blocked: boolean }
  | { status: 'noCalendar' }
  | { status: 'unavailable' }
  | { status: 'error' };

interface CalendarValue {
  added: AddedMap;
  reminder: ReminderMinutes;
  setReminder: (minutes: ReminderMinutes) => void;
  add: (items: { key: string; draft: CalendarEventDraft }[]) => Promise<AddOutcome>;
  remove: (keys: string[]) => Promise<number>;
}

const Context = createContext<CalendarValue | null>(null);

async function ensurePermission(): Promise<'granted' | 'denied' | 'blocked'> {
  let current = await Calendar.getCalendarPermissionsAsync();
  if (!current.granted && current.canAskAgain) current = await Calendar.requestCalendarPermissionsAsync();
  return current.granted ? 'granted' : current.canAskAgain ? 'denied' : 'blocked';
}

async function writableCalendar() {
  if (Platform.OS === 'ios') {
    try {
      const fallback = await Calendar.getDefaultCalendarAsync();
      if (fallback?.allowsModifications) return fallback;
    } catch {}
  }
  const found = pickCalendar(await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT));
  if (found || Platform.OS !== 'android') return found;
  // 没登录任何账户的 Android 设备:建一个只存在本机的日历
  try {
    const id = await Calendar.createCalendarAsync({
      title: 'コ咪ケ109',
      name: 'c109map',
      color: '#FF8FB1',
      entityType: Calendar.EntityTypes.EVENT,
      source: { isLocalAccount: true, name: 'コ咪ケ109', type: 'local' } as Calendar.Source,
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
      ownerAccount: 'コ咪ケ109',
    });
    return { id, allowsModifications: true };
  } catch {
    return undefined;
  }
}

/** 系统里这个事件还在不在(用户可能已在日历里删掉) */
async function stillThere(eventId: string) {
  try {
    return !!(await Calendar.getEventAsync(eventId));
  } catch {
    return false;
  }
}

export function CalendarProvider({ children }: { children: ReactNode }) {
  const [added, setAdded] = useState<AddedMap>({});
  const [reminder, setReminderState] = useState<ReminderMinutes>(DEFAULT_REMINDER);
  const [loaded, setLoaded] = useState(false);
  // 连点或并发时,始终基于最新记录
  const latest = useRef<AddedMap>({});
  latest.current = added;

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(ADDED_KEY).then((text) => setAdded(parseAdded(text))),
      AsyncStorage.getItem(REMINDER_KEY).then((text) => setReminderState(parseReminder(text))),
    ])
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(ADDED_KEY, JSON.stringify(added)).catch(() => {});
  }, [added, loaded]);

  const setReminder = useCallback((minutes: ReminderMinutes) => {
    setReminderState(minutes);
    AsyncStorage.setItem(REMINDER_KEY, String(minutes)).catch(() => {});
  }, []);

  const add = useCallback<CalendarValue['add']>(async (items) => {
    try {
      if (!(await Calendar.isAvailableAsync())) return { status: 'unavailable' };
      const permission = await ensurePermission();
      if (permission !== 'granted') return { status: 'denied', blocked: permission === 'blocked' };
      const calendar = await writableCalendar();
      if (!calendar) return { status: 'noCalendar' };
      let ok = 0;
      let failed = 0;
      let next = latest.current;
      for (const { key, draft } of items) {
        const known = next[key];
        if (known && (await stillThere(known.eventId))) continue;
        try {
          const eventId = await Calendar.createEventAsync(calendar.id, {
            title: draft.title,
            location: draft.location,
            notes: draft.notes,
            url: draft.url,
            startDate: draft.startDate,
            endDate: draft.endDate,
            timeZone: draft.timeZone,
            alarms: draft.alarms.map((a) => ({ ...a, method: Calendar.AlarmMethod.ALERT })),
          });
          next = withAdded(next, key, { eventId, calendarId: calendar.id });
          ok += 1;
        } catch {
          failed += 1;
        }
      }
      latest.current = next;
      setAdded(next);
      return { status: 'ok', added: ok, failed };
    } catch {
      return { status: 'error' };
    }
  }, []);

  const remove = useCallback<CalendarValue['remove']>(async (keys) => {
    let removed = 0;
    const gone: string[] = [];
    for (const key of keys) {
      const record = latest.current[key];
      if (!record) continue;
      try {
        if ((await Calendar.getCalendarPermissionsAsync()).granted && (await stillThere(record.eventId))) await Calendar.deleteEventAsync(record.eventId);
        gone.push(key);
        removed += 1;
      } catch {}
    }
    const next = withoutAdded(latest.current, gone);
    latest.current = next;
    setAdded(next);
    return removed;
  }, []);

  return <Context.Provider value={{ added, reminder, setReminder, add, remove }}>{children}</Context.Provider>;
}

export const useCalendar = () => useContext(Context)!;
