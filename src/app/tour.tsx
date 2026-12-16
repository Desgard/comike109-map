// 逛展路线:把当天收藏的桌位和企业展台排成一条路线(入场口 → 各站,按馆按层),在全馆联图上沿通道画出来。
// 排序在 lib/tour + lib/route,通道路径在 lib/aisle(分片计算);每一站可以交给「当前位置」Tab 带路。
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrivalMap } from '../components/ArrivalMap';
import { PickerModal } from '../components/PickerModal';
import { Icon, PixelBox, Txt } from '../components/pixel';
import { Sides } from '../components/Sides';
import { TourMap } from '../components/TourMap';
import { Button, Card, Chips, Empty, IconButton, Segmented } from '../components/ui';
import { ATLAS, gridsFor, type Leg, legSteps, runSliced, SHEETS } from '../lib/aisle';
import { DAYS3, loadDirectory, loadLookup } from '../lib/lookup';
import type { Box } from '../lib/mapGeometry';
import { defaultTickets, direction, type Direction, type Gate, gateBy, GATES, type Sheet, sheetOf, type Stop, TICKETS, type Ticket, type Tickets, world } from '../lib/route';
import { planTour, tourCandidates } from '../lib/tour';
import { useData } from '../state/data';
import { useFavorites } from '../state/favorites';
import { useFilters } from '../state/filters';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';

export default function TourScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  // 名录和网格数据很大,先把页面框架画出来再解析
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(id);
  }, []);
  return (
    <Sides>
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 6 }}>
        <View style={styles.head}>
          <IconButton icon="back" label={t.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Txt style={styles.title}>{t.tour.title}</Txt>
        </View>
        {ready ? <Tour /> : <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />}
      </View>
    </Sides>
  );
}

/** 日期:入口带来的 → 首页筛选的 → 会期内的今天(日本时间)→ 第一天 */
function initialDay(param: string | undefined, filterDay: string): string {
  const days = DAYS3 as readonly string[];
  for (const d of [param, filterDay]) if (d && days.includes(d)) return d;
  const jst = new Date(Date.now() + 9 * 3600_000);
  const d = String(jst.getUTCDate());
  return jst.getUTCMonth() === 11 && days.includes(d) ? d : '29';
}

type View_ = 'all' | Sheet | 'leg';

function legBox(stops: Stop[], leg: Leg | undefined, i: number): Box {
  const points = [stops[i], stops[i + 1]].filter(Boolean).map((s) => world(s.hall, s.x, s.y));
  if (leg) points.push(...leg.walks.flat(), ...leg.bridge);
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    l = Math.min(l, x);
    t = Math.min(t, y);
    r = Math.max(r, x);
    b = Math.max(b, y);
  }
  const w = Math.max(r - l + 120, 260);
  const h = Math.max(b - t + 120, 260);
  return { x: (l + r - w) / 2, y: (t + b - h) / 2, w, h };
}

function Tour() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const params = useLocalSearchParams<{ day?: string }>();
  const { places } = useData();
  const { ids } = useFavorites();
  const { filters } = useFilters();
  const { t, lang, placeName } = useI18n();
  const lookup = useMemo(loadLookup, []);
  const [day, setDay] = useState(() => initialDay(params.day, filters.day));
  const [tickets, setTickets] = useState<Tickets>(defaultTickets);
  const [manual, setManual] = useState<Record<string, Gate | undefined>>({});
  const [picker, setPicker] = useState<'' | 'ticket' | 'gate'>('');
  const [arrival, setArrival] = useState(false);
  const [view, setView] = useState<View_>('all');
  const [active, setActive] = useState(-1);
  const [focus, setFocus] = useState(0);

  const { stops, unplaced } = useMemo(() => {
    const found = tourCandidates({ ids, day, cells: lookup.cells, directory: loadDirectory(day), places, placeName });
    return { stops: planTour(found.stops, tickets, manual), unplaced: found.unplaced };
  }, [ids, day, places, placeName, tickets, manual, lookup]);

  // 通道路径:逐段分片计算,算完一段画一段;路线一变就取消重来
  const key = stops.map((s) => `${s.when}/${s.booth}`).join('|');
  const grids = useMemo(() => gridsFor(lookup, day), [lookup, day]);
  const [result, setResult] = useState<{ key: string; legs: (Leg | undefined)[] }>({ key: '', legs: [] });
  useEffect(() => {
    let stale = false;
    const legs: (Leg | undefined)[] = [];
    setResult({ key, legs: [] });
    const work = async () => {
      // 让页面切换动画先走完
      await new Promise((r) => setTimeout(r, 120));
      for (let i = 0; i + 1 < stops.length; i++) {
        const leg = await runSliced(legSteps(grids, stops[i], stops[i + 1]), () => stale);
        if (!leg || stale) return;
        legs[i] = leg;
        setResult({ key, legs: [...legs] });
      }
    };
    work();
    return () => {
      stale = true;
    };
    // stops 的内容由 key 代表,数据轮询产生的新数组不重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, grids]);
  const legs = result.key === key ? result.legs : [];
  const totalLegs = Math.max(0, stops.length - 1);
  const done = legs.filter(Boolean).length;

  useEffect(() => {
    setActive(-1);
    setView('all');
  }, [key]);
  const frame = useMemo(() => {
    const box = view === 'leg' && active >= 0 ? legBox(stops, legs[active], active) : view === 'all' || view === 'leg' ? ATLAS : SHEETS[view].bounds;
    return { box, token: `${view}|${active}|${focus}` };
    // 只在用户换了要看的范围时重新取景,路径陆续算出来不动镜头
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, active, focus]);
  const showLeg = (i: number) => {
    setActive(i);
    setView('leg');
    setFocus((n) => n + 1);
  };

  const hn = (h: string) => t.hallNames[h] ?? h;
  const gateText = (g: Gate) => (lang === 'zh' ? t.gateLabel(g.code, g.label) : `${g.code} · ${hn(g.hall)}`);
  const stopName = (p: Stop) => (p.kind === 'gate' ? gateText(p.gate!) : `${hn(p.hall)} ${p.booth}${p.name ? ` · ${p.name}` : ''}`);
  const area = (hall: string) => t.areaNames[sheetOf(hall) === 'east' ? 'east' : sheetOf(hall) === 'ws' ? 'west' : 'corp'];
  const describe = (d: Direction, p: Stop): string => {
    switch (d.kind) {
      case 'start': {
        const note = manual[p.when] ? t.manualStart(manual[p.when]!.code) : t.admission[tickets[p.when]][1];
        const link = d.link ? t.linkTransfer(d.link.viaEast, area(d.next.hall), d.link.gate.code) : '';
        return t.dirStart(note, gateText(p.gate!), link, stopName(d.next));
      }
      case 'end': return t.dirEnd(stopName(p));
      case 'nextDay': return t.dirNextDay(d.day, stopName(d.next));
      case 'sameHall': return t.dirSame(stopName(d.next));
      case 'hall': return t.dirHall(hn(d.from), hn(d.to), d.corridor, stopName(d.next));
      case 'sheet': return t.dirSheet(hn(d.from), hn(d.to), d.viaEast, d.level, d.gate.code, stopName(d.next));
    }
  };
  const takeMe = (s: Stop) => router.dismissTo({ pathname: '/nav', params: { dest: s.id, at: String(Date.now()) } });

  const count = stops.filter((s) => s.kind !== 'gate').length;
  const halls = stops.filter((s) => s.kind !== 'gate').map((s) => s.hall).filter((h, i, all) => h !== all[i - 1]);
  const ticket = tickets[day];
  const mapHeight = Math.round(Math.min(420, Math.max(220, window.height * 0.36)));

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.pad}>
        <Segmented value={day} onChange={setDay} options={DAYS3.map((d) => ({ value: d as string, label: `12/${d}`, sub: t.weekday[d] }))} />
      </View>
      {count ? (
        <>
          <View style={styles.chips}>
          <Chips<View_> value={view} options={[['all', t.tour.overview], ['east', t.tour.sheets.east], ['ws', t.tour.sheets.ws], ['corp', t.tour.sheets.corp]]} onChange={(v) => { setActive(-1); setView(v); setFocus((n) => n + 1); }} />
          </View>
          <TourMap day={day} stops={stops} legs={legs} active={active} frame={frame} height={mapHeight} />
        </>
      ) : null}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Button label={`${t.ticketLabel} · ${t.admission[ticket][0]}`} color={theme.card} onPress={() => setPicker('ticket')} />
        <Txt style={styles.note}>{t.admission[ticket][1]}</Txt>
        <Button label={`${t.tour.startGate} · ${manual[day] ? manual[day]!.code : t.tour.autoGate}`} color={theme.card} onPress={() => setPicker('gate')} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: arrival }} style={styles.toggle} onPress={() => setArrival(!arrival)}>
          <Txt style={{ flex: 1, color: theme.accent }}>{t.tour.arrival.title}</Txt>
          <Icon name={arrival ? 'up' : 'down'} size={20} color={theme.accent} />
        </Pressable>
        {arrival ? <ArrivalMap ticket={ticket} /> : null}

        {count ? (
          <>
            <Txt style={styles.summary}>{t.tour.summary(count, halls.map(hn).join(' → '))}</Txt>
            {done < totalLegs ? <Txt style={styles.note} accessibilityLiveRegion="polite">{t.tour.computing(done, totalLegs)}</Txt> : null}
            {stops.map((s, i) => (
              <View key={s.id} style={{ gap: 6 }}>
                <Card style={i === active || i === active + 1 ? styles.hot : undefined}>
                  <View style={styles.row}>
                    <View style={[styles.badge, s.kind === 'gate' && { backgroundColor: theme.free }]}>
                      <Txt style={styles.badgeText}>{s.kind === 'gate' ? s.gate!.code : s.order}</Txt>
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Txt>{s.kind === 'gate' ? t.routeStart : `${hn(s.hall)} · ${s.booth}`}</Txt>
                      <Txt style={styles.sub}>{s.kind === 'gate' ? gateText(s.gate!) : s.name}</Txt>
                    </View>
                    {s.kind !== 'gate' ? <Button label={t.tour.takeMe} icon="compass" color={theme.yellow} onPress={() => takeMe(s)} /> : null}
                  </View>
                </Card>
                {i + 1 < stops.length ? (
                  <Pressable accessibilityRole="button" accessibilityHint={t.tour.showLeg} onPress={() => showLeg(i)}>
                    <PixelBox unit={2} color={i === active ? '#FFE3EC' : theme.bg} contentStyle={styles.leg}>
                      <Txt style={styles.legText}>{describe(direction(s, stops[i + 1]), s)}</Txt>
                      {legs[i] && !legs[i]!.complete ? <Txt style={styles.warn}>{t.tour.noPath}</Txt> : null}
                      <Txt style={styles.link}>{t.tour.showLeg} ›</Txt>
                    </PixelBox>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <Txt style={styles.note}>{t.tour.disclaimer}</Txt>
          </>
        ) : (
          <>
            <Empty text={ids.size ? t.tour.emptyDay(day) : t.tour.emptyNoFavorites} />
            <Button label={t.tour.browse} icon="map" color={theme.yellow} onPress={() => router.push({ pathname: '/lookup', params: { day } })} />
          </>
        )}
        {unplaced.length ? <Txt style={styles.note}>{t.tour.unplaced(unplaced.join(t.sep))}</Txt> : null}
      </ScrollView>

      <PickerModal
        visible={picker === 'ticket'}
        title={t.ticketLabel}
        value={ticket}
        options={TICKETS.map((k: Ticket) => ({ value: k, label: t.admission[k][0], sub: t.admission[k][1] }))}
        onPick={(k) => {
          setTickets((cur) => ({ ...cur, [day]: k as Ticket }));
          setManual((m) => ({ ...m, [day]: undefined }));
          setPicker('');
        }}
        onClose={() => setPicker('')}
      />
      <PickerModal
        visible={picker === 'gate'}
        title={t.tour.startGate}
        value={manual[day]?.code ?? ''}
        options={[{ value: '', label: t.tour.autoGate, sub: t.tour.autoGateNote }, ...GATES.map((g) => ({ value: g.code, label: gateText(g), sub: g.official ? t.gateOfficial : t.gateSchematic }))]}
        onPick={(code) => {
          setManual((m) => ({ ...m, [day]: code ? gateBy(code) : undefined }));
          setPicker('');
        }}
        onClose={() => setPicker('')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  title: { fontSize: size.title },
  pad: { marginHorizontal: 14, marginBottom: 6 },
  content: { padding: 14, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  chips: { paddingBottom: 6 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  summary: { fontSize: size.large, lineHeight: 26 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hot: { backgroundColor: '#FFE3EC' },
  badge: { minWidth: 34, height: 34, paddingHorizontal: 3, backgroundColor: theme.cos, borderWidth: 2, borderColor: theme.ink, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: size.small },
  leg: { padding: 8, gap: 5 },
  legText: { fontSize: size.small, lineHeight: 21 },
  link: { fontSize: size.small, color: theme.accent, textAlign: 'right' },
  warn: { fontSize: size.small, color: theme.free, lineHeight: 20 },
  sub: { color: theme.sub, fontSize: size.small },
  note: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
});
