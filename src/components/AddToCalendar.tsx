// 「添加至日历」:放在已公布具体时段(日期+开始+结束)的出演/活动卡片里,没有时段就不显示。
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { buildCalendarEvent, type CalendarWords, publishedSlots, REMINDER_CHOICES, slotKey, splitSlots } from '../lib/calendar';
import { VENUE_MAP_URL } from '../lib/links';
import { zoneName } from '../lib/model';
import type { EventRecord, Place } from '../lib/types';
import { type AddOutcome, useCalendar } from '../state/calendar';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Icon, PixelBox, Txt } from './pixel';
import { Button } from './ui';

export function AddToCalendar({ event: e, place, day }: { event: EventRecord; place: Place; day: string }) {
  const { t, label, placeName, roleName } = useI18n();
  const { added, reminder, setReminder, add, remove } = useCalendar();
  const [busy, setBusy] = useState(false);
  const slots = publishedSlots(e, day);
  if (!slots.length) return null;

  const { done, todo } = splitSlots(e, slots, added);
  const words: CalendarWords = {
    coser: t.calCoser, role: t.calRole, stage: t.calStage, place: t.calPlace, booth: t.calBooth, time: t.calTime,
    photo: t.calPhoto, map: t.calMap, announcement: t.calAnnouncement, source: t.calSource, disclaimer: t.calDisclaimer,
  };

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

  const addAll = async () => {
    if (busy) return;
    const items = todo.flatMap((slot) => {
      const draft = buildCalendarEvent({
        event: e, slot, words, reminder, mapUrl: VENUE_MAP_URL,
        placeName: placeName(place), zone: label(zoneName(place.hall)), role: roleName(e),
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
      return draft ? [{ key: slotKey(e, slot), draft }] : [];
    });
    setBusy(true);
    try {
      notify(await add(items));
    } finally {
      setBusy(false);
    }
  };

  const removeAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await remove(done.map((s) => slotKey(e, s)));
      Alert.alert(t.calRemoved, undefined, [{ text: t.calOk }]);
    } finally {
      setBusy(false);
    }
  };

  const all = !todo.length;
  return (
    <View style={styles.box}>
      {done.length ? (
        <View style={styles.row}>
          <Icon name="clock" size={14} color={theme.free} />
          <Txt style={styles.state}>{all ? t.calAddedAll : t.calAddedSome(done.length, slots.length)}</Txt>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={removeAll}>
            <Txt style={styles.remove}>{t.calRemove}</Txt>
          </Pressable>
        </View>
      ) : null}
      {todo.length ? (
        <>
          <Button
            icon="plus"
            color={theme.yellow}
            disabled={busy}
            label={done.length ? t.calAddRest(todo.length) : todo.length > 1 ? t.calAddN(todo.length) : t.calAdd}
            onPress={addAll}
          />
          <View style={styles.row}>
            <Txt style={styles.sub}>{t.calReminder}</Txt>
            {REMINDER_CHOICES.map((m) => (
              <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: m === reminder }} hitSlop={4} onPress={() => setReminder(m)}>
                <PixelBox color={m === reminder ? theme.pink : theme.card} shadow={m !== reminder} unit={2} contentStyle={styles.chip}>
                  <Txt style={styles.chipText}>{t.calMinutes(m)}</Txt>
                </PixelBox>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  sub: { color: theme.sub, fontSize: size.small },
  state: { color: theme.free, fontSize: size.small, flexShrink: 1 },
  remove: { color: theme.sub, fontSize: size.small, textDecorationLine: 'underline' },
  chip: { paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: size.small },
});
