// 「当前位置」Tab:选场馆 → 标记自己的位置 → 选目的地 → 指南针箭头 + 大概距离;跨馆时先导到出口,再「切换场馆」继续。
// 位置由用户自己标记,只存在这个页面的内存里;不用 GPS,不上报。逻辑在 lib/nav.ts,校准与连通表在 data/navCalibration.ts。
// 点「开始前往」后按步数和指南针估算移动:逻辑在 lib/pdr.ts,参数在 data/pdrConfig.ts。
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle, G, Line, Path, Rect } from 'react-native-svg';
import { FloorShapes } from '../../components/FloorMap';
import { hallBox, LookupMap, type MapCell } from '../../components/LookupMap';
import { Icon, PixelBox, PixelInput, Txt } from '../../components/pixel';
import { Sides } from '../../components/Sides';
import { MapStyleSwitch, RadarDial } from '../../components/Radar';
import { type HeadingState, useHeading } from '../../components/useHeading';
import { useWalkSensors } from '../../components/useWalkSensors';
import { useMapStyle } from '../../state/mapStyle';
import { Button, Card, IconButton, Segmented } from '../../components/ui';
import { CALIBRATION } from '../../data/navCalibration';
import { PDR } from '../../data/pdrConfig';
import { type Hold, initialSession, needsRecalibration, sessionReduce, type Walk, type WalkAction } from '../../lib/pdr';
import { CELL, DAYS3, type HallId, isCircleHall, loadDirectory, loadLookup, openOn, parseSpaceId } from '../../lib/lookup';
import {
  arrowAngle, bearingBetween, compass8, distanceBetween, distanceLabel, type Hop, levelChange, northUpMatrix, phaseOf, placeTarget, planHops,
  type Point, searchTargets, spaceTarget, type Target, toNorthUp, turnOf,
} from '../../lib/nav';
import { GATES } from '../../lib/route';
import { site } from '../../lib/site';
import { useData } from '../../state/data';
import { useFilters } from '../../state/filters';
import { useI18n } from '../../state/lang';
import { size, theme } from '../../theme';

const GROUPS: [string, HallId[]][] = [
  ['east', ['e1', 'e2', 'e3', 'e7']],
  ['west', ['w1', 'w2']],
  ['south', ['s1', 's2']],
  ['corp', ['w', 's']],
];

/** 名录按日期区分:会期内默认当天(日本时间),否则第一天 */
function defaultDay(filterDay: string): string {
  if ((DAYS3 as readonly string[]).includes(filterDay)) return filterDay;
  const jst = new Date(Date.now() + 9 * 3600_000);
  const d = String(jst.getUTCDate());
  return jst.getUTCMonth() === 11 && (DAYS3 as readonly string[]).includes(d) ? d : '29';
}

export default function NavScreen() {
  return <Sides><NavContent /></Sides>;
}

function NavContent() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { places } = useData();
  const { t, placeName } = useI18n();
  const [state, dispatch] = useReducer(sessionReduce, initialSession);
  const phase = phaseOf(state);
  const walking = focused && phase === 'navigate' && state.walk.mode === 'running';
  // 两套订阅不同时开:估算时朝向来自陀螺仪 + 指南针的融合值
  const compass = useHeading(focused && (phase === 'idle' || phase === 'navigate') && !walking);
  const onSteps = useCallback((count: number, bearing: number) => dispatch({ type: 'walkSteps', count, bearing }), []);
  const sensors = useWalkSensors(walking, onSteps);
  const heading = walking ? sensors.heading : compass;
  // 离开这个 Tab 或 App 进后台:传感器会停,这段路没人记,所以转为暂停,由用户回来确认后再继续
  useEffect(() => {
    if (!focused) dispatch({ type: 'walkPause' });
  }, [focused]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') dispatch({ type: 'walkPause' });
    });
    return () => sub.remove();
  }, []);
  const hn = (h: HallId) => t.hallNames[h] ?? h;

  // 从展台详情页 / 地图展台面板点「带我去」、或从逛展路线点「带我走」跳过来(路线里的同人桌位是 space/日期/桌号)
  const { dest, at } = useLocalSearchParams<{ dest?: string; at?: string }>();
  const taken = useRef('');
  useEffect(() => {
    const key = `${dest}|${at}`;
    if (!dest || taken.current === key) return;
    const space = parseSpaceId(dest);
    const place = space ? undefined : places.find((p) => p.id === dest);
    const target = space ? spaceTarget(space.booth, loadLookup().cells, loadDirectory(space.day)) : place && placeTarget(place, loadLookup().cells, placeName(place));
    if (!target) return;
    taken.current = key;
    dispatch({ type: 'dest', target });
  }, [dest, at, places, placeName]);

  const destText = (d: Target) => [d.code, d.name].filter(Boolean).join(' · ');
  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Txt style={[styles.title, { flex: 1 }]}>{t.navTitle}</Txt>
        {phase === 'locate' || phase === 'idle' || phase === 'navigate' ? <MapStyleSwitch /> : null}
      </View>
      {state.dest && phase !== 'navigate' && phase !== 'unreachable' ? <Txt style={styles.sub} numberOfLines={2}>{t.navTo(destText(state.dest))}</Txt> : null}
    </View>
  );
  const page = { flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 6 };

  if (phase === 'locate') {
    return (
      <View style={page}>
        {header}
        <Locate
          hall={state.hall!}
          onLocate={(point) => dispatch({ type: 'locate', point })}
          onChangeHall={() => dispatch({ type: 'chooseHall' })}
        />
      </View>
    );
  }

  return (
    <View style={page}>
      {header}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 32 }]}>
        {phase === 'hall' ? (
          <>
            <Txt style={styles.step}>{t.navPickHall}</Txt>
            {GROUPS.map(([key, halls]) => (
              <Card key={key}>
                <Txt style={styles.sub}>{t.navGroups[key]}</Txt>
                <View style={styles.halls}>
                  {halls.map((h) => (
                    <Button key={h} label={hn(h)} color={key === 'corp' ? theme.pink : theme.yellow} style={styles.hallButton} onPress={() => dispatch({ type: 'hall', hall: h })} />
                  ))}
                </View>
              </Card>
            ))}
            {state.dest ? <Button label={t.navEnd} color={theme.card} onPress={() => dispatch({ type: 'clearDest' })} /> : null}
            <Txt style={styles.note}>{t.navPrivacy}</Txt>
          </>
        ) : phase === 'unreachable' ? (
          <Card>
            <Txt style={styles.sub}>{destText(state.dest!)}</Txt>
            <Txt style={{ fontSize: size.large, color: theme.accent }}>{t.navUnreachableTitle}</Txt>
            <Txt style={styles.body}>{t.navUnreachableNote}</Txt>
            <Button label={t.navChangeDest} onPress={() => dispatch({ type: 'clearDest' })} />
          </Card>
        ) : phase === 'arrived' ? (
          <Card contentStyle={{ alignItems: 'center' }}>
            <Icon name="starFill" size={48} color={theme.star} />
            <Txt style={{ fontSize: size.title }}>{t.navArrivedTitle}</Txt>
            <Txt style={{ textAlign: 'center' }}>{hn(state.me!.hall)} · {destText(state.arrived!)}</Txt>
            <Txt style={[styles.body, { textAlign: 'center' }]}>{t.navArrivedNote}</Txt>
            <Button label={t.navNext} onPress={() => dispatch({ type: 'clearDest' })} />
          </Card>
        ) : phase === 'idle' ? (
          <>
            <WhereRow hall={state.hall!} onRelocate={() => dispatch({ type: 'relocate' })} onChangeHall={() => dispatch({ type: 'chooseHall' })} />
            <Compass heading={heading} bearing={null} />
            <SensorNote heading={heading} />
            <Txt style={styles.step}>{t.navDestTitle}</Txt>
            <Search placeholder={t.navDestSearch} prefer={state.hall} onPick={(target) => dispatch({ type: 'dest', target })} />
            <MiniMap hall={state.hall!} me={state.me!} goal={null} goalLabel="" heading={heading} />
            <Txt style={styles.note}>{t.navPrivacy}</Txt>
          </>
        ) : (
          <Navigate
            me={state.me!}
            walk={state.walk}
            hold={walking ? sensors.hold : null}
            onWalk={dispatch}
            dest={state.dest!}
            destText={destText(state.dest!)}
            heading={heading}
            onSwitch={(hop) => dispatch({ type: 'switchHall', hop })}
            onArrive={() => dispatch({ type: 'arrive' })}
            onRelocate={() => dispatch({ type: 'relocate' })}
            onChangeHall={() => dispatch({ type: 'chooseHall' })}
            onClear={() => dispatch({ type: 'clearDest' })}
          />
        )}
      </ScrollView>
    </View>
  );
}

function WhereRow({ hall, onRelocate, onChangeHall }: { hall: HallId; onRelocate: () => void; onChangeHall: () => void }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Txt>{t.navYouAt(t.hallNames[hall] ?? hall)}</Txt>
      <View style={styles.row}>
        <Button label={t.navRelocate} icon="pin" color={theme.card} style={{ flex: 1 }} onPress={onRelocate} />
        <Button label={t.navChangeHall} color={theme.card} style={{ flex: 1 }} onPress={onChangeHall} />
      </View>
    </View>
  );
}

/** 搜索框 + 联想列表。名录很大,输入了内容才解析。 */
function Search({ placeholder, prefer, onPick, locating, query, setQuery }: { placeholder: string; prefer: HallId | null; onPick: (t: Target) => void; locating?: boolean; query?: string; setQuery?: (q: string) => void }) {
  const { t, placeName } = useI18n();
  const { places } = useData();
  const { filters } = useFilters();
  const [own, setOwn] = useState('');
  const [day, setDay] = useState(() => defaultDay(filters.day));
  const text = query ?? own;
  const change = setQuery ?? setOwn;
  const rows = useMemo(() => {
    if (!text.trim()) return [];
    const found = searchTargets(text, { cells: loadLookup().cells, directory: loadDirectory(day), day, places, placeName }, prefer);
    // 标记自己的位置时,没有坐标的结果没有意义
    return locating ? found.filter((r) => r.point) : found;
  }, [text, day, places, placeName, prefer, locating]);
  return (
    <View style={{ gap: 6 }}>
      <PixelBox contentStyle={styles.search}>
        <Icon name="search" size={18} color={theme.sub} />
        <PixelInput value={text} onChangeText={change} placeholder={placeholder} accessibilityLabel={placeholder} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={{ flex: 1, padding: 0 }} />
        {text ? (
          <Pressable hitSlop={12} accessibilityLabel={t.clearSearch} onPress={() => change('')}>
            <Icon name="close" size={22} color={theme.sub} />
          </Pressable>
        ) : null}
      </PixelBox>
      {text.trim() ? (
        <>
          <Segmented value={day} onChange={setDay} options={DAYS3.map((d) => ({ value: d as string, label: `12/${d}` }))} />
          {rows.length ? null : <Txt style={styles.note}>{t.navNoResult}</Txt>}
          {rows.map((r) => (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              onPress={() => {
                change('');
                onPick(r);
              }}
            >
              <PixelBox unit={2} contentStyle={styles.result}>
                <Txt style={styles.code}>{r.code}</Txt>
                <Txt style={{ flex: 1 }} numberOfLines={2}>{r.name}</Txt>
                <Txt style={styles.tag}>{r.point ? `${t.hallNames[r.point.hall]}${r.precision === 'block' ? ` · ${t.navBlockTag}` : ''}` : t.navNoPoint}</Txt>
              </PixelBox>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

function Locate({ hall, onLocate, onChangeHall }: { hall: HallId; onLocate: (p: Point) => void; onChangeHall: () => void }) {
  const { t } = useI18n();
  const { radar } = useMapStyle();
  const [query, setQuery] = useState('');
  const lookup = useMemo(loadLookup, []);
  const box = useMemo(() => hallBox(hall, lookup.grid), [hall, lookup]);
  const cells = useMemo<MapCell[]>(() => {
    if (isCircleHall(hall)) return lookup.cells.filter((c) => c.hall === hall).map((c) => ({ booth: c.booth, x: c.x, y: c.y, w: CELL, h: CELL, filled: true, saved: false }));
    return Object.entries(site.officialPositions)
      .filter(([, p]) => p[0] === hall)
      .map(([booth, [, x, y]]) => {
        const [w, h] = lookup.sizes[booth] ?? [11, 10];
        return { booth, x, y, w, h, filled: true, saved: false };
      });
  }, [hall, lookup]);
  const blocks = useMemo(() => {
    const by = new Map<string, { x: number; y: number; n: number }>();
    for (const c of lookup.cells) if (c.hall === hall && DAYS3.some((d) => openOn(c.block, d))) {
      const b = by.get(c.block) ?? { x: 0, y: 0, n: 0 };
      by.set(c.block, { x: b.x + c.x, y: b.y + c.y, n: b.n + 1 });
    }
    return [...by].map(([letter, b]) => ({ letter, x: b.x / b.n, y: b.y / b.n }));
  }, [hall, lookup]);
  const gates = useMemo(() => GATES.filter((g) => g.hall === hall), [hall]);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.locateHead}>
        <View style={styles.row}>
          <Txt style={[styles.step, { flex: 1 }]}>{t.navLocateTitle(t.hallNames[hall] ?? hall)}</Txt>
          <Button label={t.navChangeHall} color={theme.card} onPress={onChangeHall} />
        </View>
        {query ? null : <Txt style={styles.note}>{t.navLocateHint}</Txt>}
      </View>
      <ScrollView style={query.trim() ? { flex: 1 } : { flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.locateSearch}>
        <Search placeholder={t.navLocateSearch} prefer={hall} locating query={query} setQuery={setQuery} onPick={(r) => r.point && onLocate(r.point)} />
      </ScrollView>
      {query.trim() ? null : (
        <View style={styles.locateMap}>
          <LookupMap
            hall={hall}
            box={box}
            cells={cells}
            blocks={blocks}
            selected=""
            focusToken=""
            pins={[]}
            gates={gates}
            stops={[]}
            legs={[]}
            activeStop=""
            marking
            radar={radar}
            onSelect={() => {}}
            onMark={(x, y) => {
              if (x < box.x || y < box.y || x > box.x + box.w || y > box.y + box.h) return;
              onLocate({ hall, x: Math.round(x), y: Math.round(y) });
            }}
            reset=""
          />
        </View>
      )}
    </View>
  );
}

function Navigate(props: {
  me: Point;
  walk: Walk;
  hold: Hold | null;
  onWalk: (a: WalkAction) => void;
  dest: Target;
  destText: string;
  heading: HeadingState;
  onSwitch: (hop: Hop) => void;
  onArrive: () => void;
  onRelocate: () => void;
  onChangeHall: () => void;
  onClear: () => void;
}) {
  const { me, dest, heading, walk } = props;
  const { t } = useI18n();
  // 选路按用户标记的点算,箭头和距离按走出来的估算点算
  const pos = useMemo<Point>(() => (walk.at ? { hall: me.hall, ...walk.at } : me), [me, walk.at]);
  const estimating = walk.mode !== 'off';
  const hn = (h: HallId) => t.hallNames[h] ?? h;
  const hops = useMemo(() => planHops(me, dest.point!.hall), [me, dest]);
  const hop = hops?.[0];
  // 同馆指向目标,跨馆指向当前馆的出口;不连通时不画任何箭头
  const goal = hops === null ? null : (hop?.exit ?? dest.point!);
  const bearing = goal ? bearingBetween(me.hall, pos, goal) : null;
  const meters = goal ? distanceBetween(me.hall, pos, goal) : 0;
  const d = goal ? distanceLabel(me.hall, meters) : null;
  const dText = !d ? '' : d.kind === 'near' ? t.navNear(d.m) : d.kind === 'about' ? t.navAbout(d.m) : t.navRange(d.from, d.to);
  const nearby = estimating && meters <= PDR.nearbyM;
  const cal = CALIBRATION[me.hall];
  return (
    <>
      <Txt style={styles.step}>{t.navTo(props.destText)}</Txt>
      <WhereRow hall={me.hall} onRelocate={props.onRelocate} onChangeHall={props.onChangeHall} />
      {dest.precision === 'block' ? <Txt style={styles.warn}>{t.navBlockOnly}</Txt> : null}
      {hops === null ? <Txt style={styles.warn}>{t.navNoRoute}</Txt> : null}
      {hop ? (
        <Card>
          <Txt style={{ color: theme.accent }}>{t.navCross(hn(me.hall), hn(dest.point!.hall))}</Txt>
          <Txt>{t.navToExit(hop.exitGate ?? '')}</Txt>
        </Card>
      ) : null}
      {goal && d ? (
        <>
          <Compass heading={heading} bearing={bearing} />
          {nearby ? (
            <Txt style={styles.distance} accessibilityLiveRegion="polite">{hop ? t.navNearbyExit : t.navNearby}</Txt>
          ) : (
            <Txt style={styles.distance}>{estimating ? t.navLeft(dText) : dText}</Txt>
          )}
          {nearby && bearing === null ? null : (
            <Txt style={styles.turn}>
              {bearing === null
                ? t.navHere
                : heading.status === 'on'
                  ? t.navTurn[turnOf(arrowAngle(bearing, heading.heading))]
                  : t.navDirection(t.navDirs[compass8(bearing)])}
            </Txt>
          )}
          <WalkPanel walk={walk} hold={props.hold} hall={me.hall} heading={heading} onWalk={props.onWalk} onRelocate={props.onRelocate} />
          <SensorNote heading={heading} />
          <MiniMap hall={me.hall} me={pos} goal={goal} goalLabel={hop ? t.navExit : t.navGoal} heading={heading} />
          <Txt style={styles.note}>{t.navStraight}</Txt>
          {cal.scale === 'low' ? <Txt style={styles.note}>{t.navLowScale}</Txt> : null}
          {cal.bearing === 'low' ? <Txt style={styles.note}>{t.navLowBearing}</Txt> : null}
        </>
      ) : null}
      {hops?.length ? (
        <>
          {hops.map((h, i) => (
            <Card key={`${h.from}-${h.to}`}>
              <Txt style={styles.sub}>{t.navStepN(i + 1, hops.length)}</Txt>
              <Txt style={styles.body}>{t.navLink[h.kind]} {hn(h.to)}{t.navLevel[levelChange(h)]}</Txt>
            </Card>
          ))}
          <Txt style={styles.warn}>{t.navRouteWarn}</Txt>
          <Button label={t.navSwitchHall(hn(hop!.to))} color={theme.pink} onPress={() => props.onSwitch(hop!)} />
        </>
      ) : null}
      {hops?.length === 0 ? <Button label={t.navArrive} color={theme.pink} onPress={props.onArrive} /> : null}
      <View style={styles.row}>
        <Button label={t.navChangeDest} color={theme.card} style={{ flex: 1 }} onPress={props.onClear} />
      </View>
    </>
  );
}

/** 「开始前往」与估算期间的状态、校准提示、暂停 / 结束。读不到指南针时只说明原因,页面保持原来的静态导航。 */
function WalkPanel({ walk, hold, hall, heading, onWalk, onRelocate }: { walk: Walk; hold: Hold | null; hall: HallId; heading: HeadingState; onWalk: (a: WalkAction) => void; onRelocate: () => void }) {
  const { t } = useI18n();
  const box = useMemo(() => hallBox(hall, loadLookup().grid), [hall]);
  if (walk.mode === 'off') {
    if (heading.status === 'off') return <Txt style={[styles.note, { textAlign: 'center' }]}>{t.navWalkUnavailable}</Txt>;
    return <Button label={t.navGo} color={theme.pink} disabled={heading.status !== 'on'} onPress={() => onWalk({ type: 'walkStart' })} />;
  }
  const paused = walk.mode === 'paused';
  const warn = paused ? t.navWalkPaused : hold === 'posture' ? t.navHoldPosture : hold === 'sensor' ? t.navHoldSensor : null;
  return (
    <View style={{ gap: 8 }}>
      {warn ? <Txt style={styles.warn} accessibilityLiveRegion="polite">{warn}</Txt> : <Txt style={[styles.note, { textAlign: 'center' }]}>{t.navWalkNote}</Txt>}
      {needsRecalibration(walk, box) ? (
        <Card>
          <Txt style={{ color: theme.accent, lineHeight: 24 }} accessibilityLiveRegion="polite">{t.navRecalibrate}</Txt>
          <Button label={t.navRecalibrateButton} icon="pin" onPress={onRelocate} />
        </Card>
      ) : null}
      <View style={styles.row}>
        <Button label={paused ? t.navResume : t.navPause} color={paused ? theme.pink : theme.card} style={{ flex: 1 }} onPress={() => onWalk({ type: paused ? 'walkStart' : 'walkPause' })} />
        <Button label={t.navStopWalk} color={theme.card} style={{ flex: 1 }} onPress={() => onWalk({ type: 'walkEnd' })} />
      </View>
    </View>
  );
}

function SensorNote({ heading }: { heading: HeadingState }) {
  const { t } = useI18n();
  return <Txt style={[styles.note, { textAlign: 'center' }]}>{heading.status === 'on' ? t.navSensorNote : heading.status === 'off' ? t.navNoSensor : t.navSensorWait}</Txt>;
}

// 12x12 点阵箭头,指向上方
const ARROW = 'M5 0h2v1h1v1h1v1h1v1h1v2H8v6H4V6H1V4h1V3h1V2h1V1h1z';
const ARROW_FILL = 'M5 2h2v1h1v1h1v1H7v5H5V5H3V4h1V3h1z';

/** 视图中心的指南针。有传感器时盘面随手机转;没有时固定北朝上。bearing 非空时画指向目标的箭头。 */
function Compass({ heading, bearing }: { heading: HeadingState; bearing: number | null }) {
  const turn = heading.status === 'on' ? -heading.heading : 0;
  return (
    <View style={styles.dial} accessible={false}>
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${turn}deg` }] }]}>
        <Svg width="100%" height="100%" viewBox="-50 -50 100 100">
          <SvgCircle r={47} fill={theme.card} stroke={theme.ink} strokeWidth={2.5} />
          {Array.from({ length: 24 }, (_, i) => (
            <Rect key={i} x={-0.8} y={-45} width={1.6} height={i % 6 ? 3.5 : 7} fill={i ? theme.ink : theme.accent} transform={`rotate(${i * 15})`} />
          ))}
          {/* 点阵字母 N,标出北 */}
          <Path d="M-4 -36h2.5v3h2v3h1v-6h2.5v11h-2.5v-3h-2v-3h-1v6h-2.5z" fill={theme.accent} />
        </Svg>
      </View>
      {bearing === null ? (
        <View style={styles.hub} />
      ) : (
        <View style={[styles.arrow, { transform: [{ rotate: `${bearing + turn}deg` }] }]}>
          <Svg width="100%" height="100%" viewBox="0 0 12 12">
            <Path d={ARROW} fill={theme.ink} />
            <Path d={ARROW_FILL} fill={theme.pink} />
          </Svg>
        </View>
      )}
    </View>
  );
}

/** 北朝上的当前馆示意图:你、目标(或出口)。只在同一馆内连线。 */
function MiniMap({ hall, me, goal, goalLabel, heading }: { hall: HallId; me: Point; goal: { x: number; y: number } | null; goalLabel: string; heading: HeadingState }) {
  const { t } = useI18n();
  const { radar } = useMapStyle();
  const lookup = useMemo(loadLookup, []);
  const box = useMemo(() => hallBox(hall, lookup.grid), [hall, lookup]);
  const cells = useMemo(() => {
    const rect = (x: number, y: number, w: number, h: number) => `M${x - w / 2} ${y - h / 2}h${w}v${h}h${-w}z`;
    if (isCircleHall(hall)) return lookup.cells.filter((c) => c.hall === hall).map((c) => rect(c.x, c.y, CELL, CELL)).join('');
    return Object.entries(site.officialPositions)
      .filter(([, p]) => p[0] === hall)
      .map(([num, [, x, y]]) => rect(x, y, ...(lookup.sizes[num] ?? ([11, 10] as [number, number]))))
      .join('');
  }, [hall, lookup]);
  if (radar) return <RadarMini hall={hall} me={me} goal={goal} heading={heading} />;
  const corners = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].map(([x, y]) => toNorthUp(hall, { x, y }));
  const minX = Math.min(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y));
  const w = Math.max(...corners.map((p) => p.x)) - minX;
  const h = Math.max(...corners.map((p) => p.y)) - minY;
  const pad = Math.max(w, h) * 0.04;
  const r = Math.max(w, h) * 0.028;
  const a = toNorthUp(hall, me);
  const b = goal ? toNorthUp(hall, goal) : null;
  return (
    <PixelBox contentStyle={{ padding: 6, gap: 6 }}>
      <View accessible accessibilityLabel={t.navMiniMap(t.hallNames[hall] ?? hall)} style={{ width: '100%', aspectRatio: (w + 2 * pad) / (h + 2 * pad), maxHeight: 340 }}>
        <Svg width="100%" height="100%" viewBox={`${minX - pad} ${minY - pad} ${w + 2 * pad} ${h + 2 * pad}`}>
          <G transform={northUpMatrix(hall)}>
            {isCircleHall(hall) ? <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill={theme.floor} stroke={theme.ink} strokeWidth={2} /> : <FloorShapes floor={hall as 'w' | 's'} />}
            <Path d={cells} fill={theme.booth} />
          </G>
          {b ? <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={theme.accent} strokeWidth={r * 0.35} strokeDasharray={`${r} ${r * 0.6}`} /> : null}
          {b ? <Rect x={b.x - r} y={b.y - r} width={r * 2} height={r * 2} fill={theme.yellow} stroke={theme.ink} strokeWidth={r * 0.3} /> : null}
          <SvgCircle cx={a.x} cy={a.y} r={r} fill={theme.west} stroke={theme.card} strokeWidth={r * 0.3} />
        </Svg>
        <Txt style={styles.north}>N ↑</Txt>
      </View>
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: theme.west, borderRadius: 6 }]} />
        <Txt style={styles.sub}>{t.navMe}</Txt>
        {b ? (
          <>
            <View style={[styles.dot, { backgroundColor: theme.yellow }]} />
            <Txt style={styles.sub}>{goalLabel}</Txt>
          </>
        ) : null}
      </View>
    </PixelBox>
  );
}

/** 雷达图版的小地图:以你为中心、前方朝上;目标超出量程时停在盘边。 */
function RadarMini({ hall, me, goal, heading }: { hall: HallId; me: Point; goal: { x: number; y: number } | null; heading: HeadingState }) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState(0);
  const points = useMemo(() => {
    const raw = isCircleHall(hall)
      ? loadLookup().cells.filter((c) => c.hall === hall)
      : Object.values(site.officialPositions).filter((p) => p[0] === hall).map(([, x, y]) => ({ x, y }));
    return raw.map((p) => toNorthUp(hall, p));
  }, [hall]);
  const a = toNorthUp(hall, me);
  const b = goal ? toNorthUp(hall, goal) : null;
  // 默认量程刚好装下目标
  const base = b ? Math.min(160, Math.max(20, Math.hypot(b.x - a.x, b.y - a.y) * 1.3)) : 50;
  const range = base * 2 ** -zoom;
  return (
    <View style={{ gap: 8 }}>
      <RadarDial me={a} goal={b} others={points} heading={heading.status === 'on' ? heading.heading : 0} rangeM={range} label={t.navMiniMap(t.hallNames[hall] ?? hall)} />
      <View style={[styles.row, { justifyContent: 'center' }]}>
        <IconButton icon="plus" label={t.zoomIn} onPress={() => setZoom((z) => Math.min(3, z + 1))} />
        <IconButton icon="minus" label={t.zoomOut} onPress={() => setZoom((z) => Math.max(-3, z - 1))} />
        <IconButton icon="full" label={t.fit} onPress={() => setZoom(0)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: size.title },
  content: { paddingHorizontal: 14, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  step: { fontSize: size.large, lineHeight: 26 },
  sub: { color: theme.sub, fontSize: size.small },
  note: { color: theme.sub, fontSize: size.small, lineHeight: 20 },
  body: { lineHeight: 24 },
  warn: { fontSize: size.small, lineHeight: 20, padding: 8, backgroundColor: '#FFF3CF', borderWidth: 2, borderColor: theme.star },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  halls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hallButton: { minWidth: '46%', flexGrow: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 44 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 8, minHeight: 44 },
  code: { minWidth: 46, color: theme.accent },
  tag: { color: theme.sub, fontSize: size.small, maxWidth: '38%', textAlign: 'right' },
  locateHead: { paddingHorizontal: 14, gap: 6, paddingBottom: 8 },
  locateSearch: { paddingHorizontal: 14, paddingBottom: 8 },
  locateMap: { flex: 1, borderTopWidth: 3, borderColor: theme.ink, overflow: 'hidden' },
  dial: { width: 220, height: 220, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  hub: { width: 14, height: 14, backgroundColor: theme.west, borderWidth: 2, borderColor: theme.ink },
  arrow: { width: 112, height: 112 },
  distance: { fontSize: size.hero, textAlign: 'center', lineHeight: 38 },
  turn: { fontSize: size.large, textAlign: 'center', color: theme.accent, lineHeight: 26 },
  north: { position: 'absolute', top: 0, right: 2, fontSize: size.small },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderWidth: 2, borderColor: theme.ink },
});
