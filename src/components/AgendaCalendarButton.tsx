// 收藏页日程里每条演出的「写入系统日历」图标:点一下写入(带提醒),已写入再点移除。
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable } from 'react-native';
import { buildCalendarEvent, type CalendarWords, publishedSlots, slotKey } from '../lib/calendar';
import { VENUE_MAP_URL } from '../lib/links';
import { zoneName } from '../lib/model';
import type { EventRecord, Place } from '../lib/types';
import { type AddOutcome, useCalendar } from '../state/calendar';
import { useI18n } from '../state/lang';
import { theme } from '../theme';
import { Icon } from './pixel';

export function AgendaCalendarButton({ event: e, place, slot }: { event: EventRecord; place: Place; slot: string }) {
  const { t, label, placeName, roleName } = useI18n();
  const { added, reminder, add, remove } = useCalendar();
  const [busy, setBusy] = useState(false);
  // 只有已确认、有完整时段的才能写日历
  if (!publishedSlots(e).includes(slot)) return null;
  const key = slotKey(e, slot);
  const done = !!added[key];

  const notify = (outcome: AddOutcome) => {
    if (outcome.status === 'ok') {
      Alert.alert(outcome.failed ? t.calPartial(outcome.added, outcome.added + outcome.failed) : t.calDone(outcome.added), undefined, [{ text: t.calOk }]);
    } else if (outcome.status === 'denied') {
      Alert.alert(t.calDeniedTitle, t.calDeniedBody, [
        { text: t.calCancel, style: 'cancel' },
        { text: t.calOpenSettings, onPress: () => Linking.openSettings().catch(() => {}) },
      ]);
    } else {
      Alert.alert('', outcome.status === 'noCalendar' ? t.calNoCalendar : outcome.status === 'unavailable' ? t.calUnavailable : t.calFailed, [{ text: t.calOk }]);
    }
  };

  const press = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (done) {
        await remove([key]);
        Alert.alert(t.calRemoved, undefined, [{ text: t.calOk }]);
        return;
      }
      const words: CalendarWords = {
        coser: t.calCoser, role: t.calRole, stage: t.calStage, place: t.calPlace, booth: t.calBooth, time: t.calTime,
        photo: t.calPhoto, map: t.calMap, announcement: t.calAnnouncement, source: t.calSource, disclaimer: t.calDisclaimer,
      };
      const draft = buildCalendarEvent({
        event: e, slot, words, reminder, mapUrl: VENUE_MAP_URL,
        placeName: placeName(place), zone: label(zoneName(place.hall)), role: roleName(e),
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
      if (draft) notify(await add([{ key, draft }]));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={done ? t.calWritten : t.calWrite} accessibilityState={{ selected: done, busy }} hitSlop={8} disabled={busy} onPress={press} style={{ opacity: busy ? 0.5 : 1 }}>
      <Icon name={done ? 'calendarCheck' : 'calendar'} size={24} color={done ? theme.gift : theme.ink} />
    </Pressable>
  );
}
