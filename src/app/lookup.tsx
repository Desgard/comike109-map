// 摊位查询:全馆同人桌位(社团名录)、企业展位、收藏路线、入场口和本机标签点。
// 单馆地图 + 馆切换(原网页是一张全馆联图,这里按馆看,换馆换层用文字指引)。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoothPresence } from '../components/BoothPresence';
import { type BlockLabel, hallBox, LookupMap, type MapCell } from '../components/LookupMap';
import { Icon, PixelBox, PixelInput, Txt } from '../components/pixel';
import { PickerModal } from '../components/PickerModal';
import { Sides } from '../components/Sides';
import { Button, Chips, Empty, FavoriteButton, IconButton, LinkButton, Segmented } from '../components/ui';
import {
  ALL_HALLS, CELL, circlePage, DAYS3, dayPage, type HallId, isCircleHall, isHall, loadDirectory, loadLookup, openOn, PIN_KEY, type Pin, parsePins,
  parseSpaceId, searchDays, searchSpaces, spaceId, spacesOn, upsertPin,
} from '../lib/lookup';
import { hasPresence } from '../lib/presence';
import { fold } from '../lib/text';
import { direction, type Direction, GATES, type Gate, defaultTickets, legsIn, planRoute, sheetOf, type Stop, TICKETS, type Ticket, type Tickets } from '../lib/route';
import { site } from '../lib/site';
import { useData } from '../state/data';
import { useFavorites } from '../state/favorites';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';

export default function LookupScreen() {
  const [ready, setReady] = useState(false);
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // 名录数据很大,先把页面框架画出来再解析
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(id);
  }, []);
  return (
    <Sides>
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 6 }}>
        <View style={styles.head}>
          <IconButton icon="back" label={t.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Txt style={styles.title}>{t.lookupTitle}</Txt>
        </View>
        {ready ? <Lookup /> : <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />}
      </View>
    </Sides>
  );
}

type Filter = 'all' | 'fav' | 'pins';
const sheetArea = (hall: string) => (sheetOf(hall) === 'east' ? 'east' : sheetOf(hall) === 'ws' ? 'west' : 'corp');

function Lookup() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; booth?: string }>();
  const { places, data } = useData();
  const { ids } = useFavorites();
  const { t, lang, placeName } = useI18n();
  const lookup = useMemo(loadLookup, []);

  const startCell = params.booth ? lookup.cells.find((c) => c.booth === params.booth) : undefined;
  const [day, setDay] = useState(DAYS3.includes(params.day as never) ? (params.day as string) : '29');
  const [hall, setHall] = useState<HallId>((startCell?.hall as HallId) ?? 'e2');
  const [selected, setSelected] = useState(startCell?.booth ?? '');
  const [focusToken, setFocusToken] = useState(startCell ? 'start' : '');
  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'day' | 'all'>('day');
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(150);
  const [doors, setDoors] = useState(true);
  const [pins, setPins] = useState<Pin[]>([]);
  const [draft, setDraft] = useState<Pin | null>(null);
  const [marking, setMarking] = useState(false);
  const [guiding, setGuiding] = useState(false);
  const [scope, setScope] = useState<'today' | 'all'>('today');
  const [startDay, setStartDay] = useState(day);
  const [tickets, setTickets] = useState<Tickets>(defaultTickets);
  const [manual, setManual] = useState<Record<string, Gate | undefined>>({});
  const [cursorId, setCursorId] = useState('');
  const [pickTicket, setPickTicket] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(PIN_KEY).then((text) => setPins(parsePins(text))).catch(() => {});
  }, []);
  const savePins = (next: Pin[]) => {
    setPins(next);
    AsyncStorage.setItem(PIN_KEY, JSON.stringify(next)).catch(() => {});
  };

  const spaces = useMemo(() => spacesOn(lookup.cells, loadDirectory(day), places, day), [lookup, day, places]);
  const spaceBy = useMemo(() => new Map(spaces.map((s) => [s.booth, s])), [spaces]);
  const companies = useMemo(() => places.filter((p) => p.kind === 'corp' && site.officialPositions[p.booth]), [places]);
  const companyBy = useMemo(() => new Map(companies.map((p) => [p.booth, p])), [companies]);

  const cells = useMemo<MapCell[]>(() => {
    if (isCircleHall(hall)) {
      return spaces.filter((s) => s.hall === hall).map((s) => ({ booth: s.booth, x: s.x, y: s.y, w: CELL, h: CELL, filled: s.circles.length > 0 || s.places.length > 0, saved: ids.has(s.id), presence: s.places.some((p) => hasPresence(p.entries, day)) }));
    }
    return companies
      .filter((p) => site.officialPositions[p.booth][0] === hall)
      .map((p) => {
        const [, x, y] = site.officialPositions[p.booth];
        const [w, h] = lookup.sizes[p.booth] ?? [11, 10];
        return { booth: p.booth, x, y, w, h, filled: true, saved: ids.has(p.id) };
      });
  }, [hall, spaces, companies, ids, lookup, day]);
  const blocks = useMemo<BlockLabel[]>(() => {
    const by = new Map<string, { x: number; y: number; n: number }>();
    for (const s of spaces) if (s.hall === hall) {
      const b = by.get(s.block) ?? { x: 0, y: 0, n: 0 };
      by.set(s.block, { x: b.x + s.x, y: b.y + s.y, n: b.n + 1 });
    }
    return [...by].map(([letter, b]) => ({ letter, x: b.x / b.n, y: b.y / b.n }));
  }, [hall, spaces]);
  const box = useMemo(() => hallBox(hall, lookup.grid), [hall, lookup]);

  // ---- 路线 ----
  const stops = useMemo<Stop[]>(() => {
    if (!guiding) return [];
    const candidates: Stop[] = [];
    for (const id of ids) {
      const s = parseSpaceId(id);
      if (s) {
        if (scope === 'today' && s.day !== startDay) continue;
        const cell = lookup.cells.find((c) => c.booth === s.booth);
        if (!cell || !openOn(cell.block, s.day)) continue;
        const brand = [...new Set((loadDirectory(s.day).get(s.booth) ?? []).map((r) => r.brand))].join(' / ');
        candidates.push({ id, kind: 'space', when: s.day, hall: cell.hall, x: cell.x, y: cell.y, booth: s.booth, name: brand });
      }
    }
    for (const p of companies) {
      if (!ids.has(p.id)) continue;
      const [floor, x, y] = site.officialPositions[p.booth];
      candidates.push({ id: p.id, kind: 'corp', when: startDay, hall: floor, x, y, booth: p.booth, name: placeName(p) });
    }
    return planRoute(candidates, tickets, manual);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guiding, ids, scope, startDay, tickets, manual, companies, lookup, lang]);
  const cursor = Math.max(0, stops.findIndex((s) => s.id === cursorId));
  const current = stops[cursor];
  const total = stops.filter((s) => s.kind !== 'gate').length;

  const focus = (nextHall: HallId, key: string) => {
    setHall(nextHall);
    setSelected(key);
    setFocusToken(`${nextHall}|${key}|${Date.now()}`);
    setMarking(false);
    setDraft(null);
  };
  const visit = (i: number) => {
    const stop = stops[i];
    if (!stop || !isHall(stop.hall)) return;
    setCursorId(stop.id);
    setDay(stop.when);
    focus(stop.hall, stop.kind === 'gate' ? `@${stop.gate!.code}` : stop.booth);
  };
  const generate = () => {
    setStartDay(day);
    setGuiding(true);
    setFilter('all');
    setQuery('');
    setCursorId('');
  };
  // 刚开始路线时跳到入场口
  useEffect(() => {
    if (guiding && stops.length && !cursorId) visit(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guiding, stops]);

  const hn = (h: string) => t.hallNames[h] ?? h;
  const gateText = (g: Gate) => (lang === 'zh' ? t.gateLabel(g.code, g.label) : `${g.code} · ${hn(g.hall)}`);
  const stopName = (p: Stop) => (p.kind === 'gate' ? gateText(p.gate!) : `${hn(p.hall)} ${p.booth}${p.name ? ` · ${p.name}` : ''}`);
  const describe = (d: Direction, p: Stop): string => {
    switch (d.kind) {
      case 'start': {
        const note = manual[p.when] ? t.manualStart(manual[p.when]!.code) : t.admission[tickets[p.when]][1];
        const link = d.link ? t.linkTransfer(d.link.viaEast, t.areaNames[sheetArea(d.next.hall)], d.link.gate.code) : '';
        return t.dirStart(note, gateText(p.gate!), link, stopName(d.next));
      }
      case 'end': return t.dirEnd(stopName(p));
      case 'nextDay': return t.dirNextDay(d.day, stopName(d.next));
      case 'sameHall': return t.dirSame(stopName(d.next));
      case 'hall': return t.dirHall(hn(d.from), hn(d.to), d.corridor, stopName(d.next));
      case 'sheet': return t.dirSheet(hn(d.from), hn(d.to), d.viaEast, d.level, d.gate.code, stopName(d.next));
    }
  };

  // ---- 搜索与列表 ----
  interface Row { key: string; hall: HallId; booth: string; title: string; sub: string; saved: boolean; day?: string }
  // 三天搜索:另外两天的名录用到才整理;deferred 让选项先亮起来
  const across = useDeferredValue(searchScope === 'all' && !!query.trim());
  const daySpaces = useMemo(
    () => (across ? searchDays(day).map((d) => (d === day ? spaces : spacesOn(lookup.cells, loadDirectory(d), places, d))) : null),
    [across, day, spaces, lookup, places],
  );
  const rows = useMemo<Row[]>(() => {
    const raw = query.trim();
    const out: Row[] = [];
    const spaceRow = (s: (typeof spaces)[number]): Row => ({ key: s.id, hall: s.hall as HallId, booth: s.booth, title: s.booth, sub: s.brand, saved: ids.has(s.id), day: s.day });
    if (raw) {
      for (const list of daySpaces ?? [spaces]) for (const s of searchSpaces(list, raw)) out.push(spaceRow(s));
      const term = fold(raw);
      for (const p of companies) {
        if (fold([p.booth, p.name, p.original, placeName(p)].join(' ')).includes(term)) out.push({ key: p.id, hall: site.officialPositions[p.booth][0], booth: p.booth, title: p.booth, sub: placeName(p), saved: ids.has(p.id) });
      }
      for (const p of pins) if (fold(p.name).includes(term)) out.push({ key: `pin:${p.key}`, hall: p.side, booth: `pin:${p.key}`, title: t.pinDefault, sub: p.name, saved: false });
      return out;
    }
    if (filter === 'fav') {
      for (const s of spaces) if (ids.has(s.id)) out.push(spaceRow(s));
      for (const p of companies) if (ids.has(p.id)) out.push({ key: p.id, hall: site.officialPositions[p.booth][0], booth: p.booth, title: p.booth, sub: placeName(p), saved: true });
    } else if (filter === 'pins') {
      for (const p of pins) out.push({ key: `pin:${p.key}`, hall: p.side, booth: `pin:${p.key}`, title: t.pinDefault, sub: p.name, saved: false });
    }
    return out;
  }, [query, filter, spaces, daySpaces, companies, pins, ids, placeName, t]);
  const showList = !!query.trim() || filter !== 'all';

  const pickRow = (r: Row) => {
    setQuery('');
    setFilter('all');
    if (r.booth.startsWith('pin:')) {
      const pin = pins.find((p) => `pin:${p.key}` === r.booth);
      if (pin) {
        focus(pin.side, r.booth);
        setDraft(pin);
      }
      return;
    }
    if (r.day && r.day !== day) {
      setDay(r.day);
      if (guiding && scope === 'today') setStartDay(r.day);
    }
    focus(r.hall, r.booth);
  };

  // ---- 选中 ----
  const onSelect = useCallback(
    (key: string) => {
      if (key.startsWith('pin:')) {
        const pin = pins.find((p) => `pin:${p.key}` === key);
        setSelected(key);
        if (pin) setDraft(pin);
        return;
      }
      setDraft(null);
      setSelected((prev) => (prev === key ? '' : key));
    },
    [pins],
  );
  const onMark = useCallback(
    (x: number, y: number) => {
      const pin: Pin = { key: `pin-${Date.now().toString(36)}`, side: hall, name: '', x: Math.round(x), y: Math.round(y) };
      setMarking(false);
      setDraft(pin);
      setSelected(`pin:${pin.key}`);
    },
    [hall],
  );

  const space = isCircleHall(hall) ? spaceBy.get(selected) : undefined;
  const company = !isCircleHall(hall) ? companyBy.get(selected) : undefined;
  const gate = selected.startsWith('@') ? GATES.find((g) => `@${g.code}` === selected) : undefined;
  const visibleGates = GATES.filter((g) => g.hall === hall && (doors || (current?.gate?.code === g.code) || manual[day]?.code === g.code));
  const mapPins = draft && !pins.some((p) => p.key === draft.key) ? [...pins, draft] : pins.map((p) => (draft && p.key === draft.key ? draft : p));
  const legs = guiding ? legsIn(stops, hall, day) : [];
  const ticket = tickets[day];

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.pad}>
        <Segmented
          value={day}
          onChange={(d) => {
            setDay(d);
            setSelected('');
            if (guiding && scope === 'today') setStartDay(d);
          }}
          options={DAYS3.map((d) => ({ value: d as string, label: `12/${d}`, sub: t.weekday[d] }))}
        />
      </View>
      <PixelBox style={[styles.pad, { marginTop: 6 }]} contentStyle={styles.search}>
        <Icon name="search" size={18} color={theme.sub} />
        <PixelInput value={query} onChangeText={(q) => { setQuery(q); setLimit(150); }} placeholder={t.lookupSearch} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={{ flex: 1, padding: 0 }} />
        {query ? (
          <Pressable hitSlop={12} onPress={() => setQuery('')}>
            <Icon name="close" size={22} color={theme.sub} />
          </Pressable>
        ) : null}
      </PixelBox>
      {query.trim() ? <Chips<'day' | 'all'> value={searchScope} options={[['day', t.searchScopeDay(day)], ['all', t.searchScopeAll]]} onChange={(v) => { setSearchScope(v); setLimit(150); }} /> : null}
      <Chips value={hall} options={ALL_HALLS.map((h): [HallId, string] => [h, hn(h)])} onChange={(h) => { setHall(h); setSelected(''); setFilter('all'); setQuery(''); setDraft(null); setMarking(false); }} />
      <Chips<Filter> value={filter} options={[['all', t.lookupAll], ['fav', t.lookupFav], ['pins', t.lookupPins]]} onChange={(f) => { setFilter(f); setQuery(''); setLimit(150); }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tools} style={{ flexGrow: 0 }}>
        <Button label={guiding ? t.routeEnd : t.routeMake} icon="map" color={guiding ? theme.pink : theme.yellow} onPress={() => (guiding ? (setGuiding(false), setCursorId('')) : generate())} />
        <Button label={t.pinAdd} icon="pin" color={marking ? theme.pink : theme.card} onPress={() => { setMarking((m) => !m); setDraft(null); setSelected(''); }} />
        <Button label={doors ? t.gatesHide : t.gatesShow} color={theme.card} onPress={() => setDoors((d) => !d)} />
        <Button label={`${t.ticketLabel} · ${manual[day] ? manual[day]!.code : t.admission[ticket][0]}`} color={theme.card} onPress={() => setPickTicket(true)} />
      </ScrollView>

      {guiding ? (
        <PixelBox style={styles.pad} contentStyle={{ padding: 8, gap: 6 }}>
          <View style={styles.rowc}>
            <Txt style={{ flex: 1 }}>{current ? (current.kind === 'gate' ? t.routeStart : t.routeStep(current.order!, total)) : ''}</Txt>
            <Pressable accessibilityRole="button" onPress={() => { setScope((s) => (s === 'today' ? 'all' : 'today')); setCursorId(''); }}>
              <Txt style={{ color: theme.accent }}>{scope === 'today' ? t.routeToday : t.routeAll} ⇄</Txt>
            </Pressable>
          </View>
          {total === 0 ? (
            <Txt style={styles.sub}>{ids.size ? t.routeEmpty : t.routeNoFav}</Txt>
          ) : current ? (
            <>
              <Txt>{current.when !== day ? t.routeOtherDay : describe(direction(current, stops[cursor + 1]), current)}</Txt>
              <Txt style={styles.sub}>{t.routeSchematic}</Txt>
              <Pressable accessibilityRole="button" hitSlop={6} onPress={() => router.push({ pathname: '/tour', params: { day } })}>
                <Txt style={{ color: theme.accent }}>{t.tour.fromLookup} ›</Txt>
              </Pressable>
              <View style={styles.rowc}>
                <Button label={t.routePrev} color={theme.card} disabled={cursor === 0} onPress={() => visit(cursor - 1)} style={{ flex: 1 }} />
                <Button label={t.routeNext} disabled={cursor >= stops.length - 1} onPress={() => visit(cursor + 1)} style={{ flex: 1 }} />
              </View>
            </>
          ) : null}
        </PixelBox>
      ) : null}

      <Txt style={styles.info}>{marking ? t.pinMarking : isCircleHall(hall) ? t.lookupInfoCircle(day) : t.lookupInfoCorp}{!marking && cells.some((c) => c.presence) ? `\n${t.presence.mapLegend}` : ''}</Txt>

      {showList ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
          {rows.length ? null : <Empty text={query.trim() ? (across ? t.lookupNoneAll : t.lookupNone) : filter === 'fav' ? t.lookupNoFav : t.lookupNoPins} />}
          {rows.slice(0, limit).map((r) => (
            <Pressable key={r.key} accessibilityRole="button" onPress={() => pickRow(r)} style={styles.row}>
              {across && r.day ? <Txt style={styles.rowDay}>12/{r.day}</Txt> : null}
              <Txt style={{ width: 60 }}>{r.title}</Txt>
              <Txt style={{ flex: 1 }} numberOfLines={2}>{r.sub}</Txt>
              <Txt style={styles.sub}>{r.saved ? '♥ ' : ''}{hn(r.hall)}</Txt>
            </Pressable>
          ))}
          {rows.length > limit ? <Button label={t.lookupMore(rows.length - limit)} color={theme.card} onPress={() => setLimit((n) => n + 150)} style={styles.pad} /> : null}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <LookupMap
            hall={hall}
            box={box}
            cells={cells}
            blocks={blocks}
            selected={selected}
            focusToken={focusToken}
            pins={mapPins}
            gates={visibleGates}
            stops={guiding ? stops : []}
            legs={legs}
            activeStop={current?.id ?? ''}
            marking={marking}
            onSelect={onSelect}
            onMark={onMark}
            reset=""
          />
          {draft ? (
            <PixelBox style={styles.card} contentStyle={{ padding: 10, gap: 8 }}>
              <PixelInput value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} placeholder={t.pinNamePlaceholder} maxLength={40} autoFocus style={styles.input} />
              <View style={styles.rowc}>
                <Button label={t.pinSave} disabled={!draft.name.trim()} onPress={() => { savePins(upsertPin(pins, { ...draft, name: draft.name.trim() })); setDraft(null); setSelected(''); }} style={{ flex: 1 }} />
                {pins.some((p) => p.key === draft.key) ? <Button label={t.pinDelete} color={theme.pink} onPress={() => { savePins(pins.filter((p) => p.key !== draft.key)); setDraft(null); setSelected(''); }} style={{ flex: 1 }} /> : null}
                <Button label={t.pinCancel} color={theme.card} onPress={() => { setDraft(null); setSelected(''); }} style={{ flex: 1 }} />
              </View>
            </PixelBox>
          ) : gate ? (
            <PixelBox style={styles.card} contentStyle={{ padding: 10, gap: 8 }}>
              <Txt style={{ fontSize: size.large }}>{gateText(gate)}</Txt>
              <Txt style={styles.sub}>{gate.official ? t.gateOfficial : t.gateSchematic}</Txt>
              <View style={styles.rowc}>
                <Button label={t.gateStartHere} onPress={() => { setManual((m) => ({ ...m, [day]: gate })); setSelected(''); }} style={{ flex: 1 }} />
                {manual[day] ? <Button label={t.gateRestore} color={theme.card} onPress={() => setManual((m) => ({ ...m, [day]: undefined }))} style={{ flex: 1 }} /> : null}
              </View>
            </PixelBox>
          ) : space ? (
            <PixelBox style={styles.card} contentStyle={{ padding: 0 }}>
              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ padding: 10, gap: 8 }} nestedScrollEnabled>
                <View style={styles.rowc}>
                  <Txt style={{ flex: 1, fontSize: size.large }}>{t.lookupSpot(hn(space.hall), space.booth)}</Txt>
                  <FavoriteButton id={space.id} size={30} />
                  <Pressable hitSlop={10} onPress={() => setSelected('')}><Icon name="close" size={24} /></Pressable>
                </View>
                <Txt style={styles.sub}>12/{day} · {t.lookupBlock(space.block)}</Txt>
                {space.circles.map((c) => (
                  <View key={c.id + c.suffix} style={styles.entry}>
                    <Txt>{space.booth}{c.suffix} · {c.brand}</Txt>
                    {c.author !== c.brand ? <Txt style={styles.sub}>{t.circlePenName} · {c.author}</Txt> : null}
                    {c.genre ? <Txt style={styles.sub}>{t.circleGenre} · {c.genre}</Txt> : null}
                    <LinkButton label={t.circleProfile} url={circlePage(c.id)} />
                  </View>
                ))}
                {space.circles.length ? null : <Txt style={styles.sub}>{t.lookupNoCircles}</Txt>}
                {space.places.map((p) => (
                  <View key={p.id} style={{ gap: 6 }}>
                    <Pressable accessibilityRole="button" style={styles.entry} onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id, day } })}>
                      <Txt style={{ color: theme.cos }}>{t.verifiedHere} · {p.name}</Txt>
                      <Txt style={styles.sub}>{p.entries.filter((e) => e.dates.includes(day)).map((e) => e.coser).join(t.sep)}</Txt>
                      <Txt style={{ color: theme.accent }}>{t.openPlaceCard} ›</Txt>
                    </Pressable>
                    {p.entries.map((e) => <BoothPresence key={e.id} event={e} day={day} />)}
                  </View>
                ))}
                <View style={styles.links}>
                  <LinkButton label={t.circleLabo(day)} url={dayPage(day)} />
                  <LinkButton label={t.officialLayout} url={`https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf#page=${({ e1: 3, e2: 3, e3: 3, e7: 4 } as Record<string, number>)[space.hall] ?? 5}`} />
                </View>
              </ScrollView>
            </PixelBox>
          ) : company ? (
            <PixelBox style={styles.card} contentStyle={{ padding: 10, gap: 8 }}>
              <View style={styles.rowc}>
                <Txt style={{ flex: 1, fontSize: size.large }}>{company.booth} · {placeName(company)}</Txt>
                <FavoriteButton id={company.id} size={30} />
                <Pressable hitSlop={10} onPress={() => setSelected('')}><Icon name="close" size={24} /></Pressable>
              </View>
              <Button label={t.openPlaceCard} onPress={() => router.push({ pathname: '/place/[id]', params: { id: company.id, day } })} />
              <LinkButton label={t.officialPamphlet} url={data.mapUrl || 'https://www.comiket.co.jp/info-a/C109/C109kigyou/C109_Kigyou_Booth_Pamphlet.pdf'} />
            </PixelBox>
          ) : (
            <Txt style={[styles.sub, styles.help]}>{t.lookupHelp}</Txt>
          )}
        </View>
      )}

      <PickerModal
        visible={pickTicket}
        title={t.ticketLabel}
        value={ticket}
        options={TICKETS.map((k: Ticket) => ({ value: k, label: t.admission[k][0], sub: t.admission[k][1] }))}
        onPick={(k) => {
          setTickets((cur) => ({ ...cur, [day]: k as Ticket }));
          setManual((m) => ({ ...m, [day]: undefined }));
          setPickTicket(false);
        }}
        onClose={() => setPickTicket(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  title: { fontSize: size.title },
  pad: { marginHorizontal: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 40 },
  tools: { gap: 8, paddingHorizontal: 14, paddingVertical: 6 },
  rowc: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sub: { color: theme.sub, fontSize: size.small },
  info: { color: theme.sub, fontSize: size.small, paddingHorizontal: 16, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 2, borderTopColor: theme.sunken },
  rowDay: { color: theme.cos, fontSize: size.small, width: 46 },
  card: { marginHorizontal: 10, marginBottom: 8 },
  entry: { gap: 3, padding: 8, borderWidth: 2, borderColor: theme.sunken, backgroundColor: theme.bg },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  input: { borderWidth: 2, borderColor: theme.ink, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: theme.card, fontSize: size.body },
  help: { paddingHorizontal: 16, paddingVertical: 8 },
});
