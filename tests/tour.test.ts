import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bridgeBetween, buildGrid, type Grid, gridsFor, legSteps, pathPoints, runSliced, STEP, tablesOn, walkSteps, type XY } from '../src/lib/aisle';
import { loadDirectory, loadLookup, spaceId } from '../src/lib/lookup';
import { defaultTickets, GATES, gateBy, sheetOf, type Stop, TICKETS, type Tickets } from '../src/lib/route';
import { site } from '../src/lib/site';
import { planTour, tourCandidates } from '../src/lib/tour';
import type { EventRecord, Place } from '../src/lib/types';

const lookup = loadLookup();
const run = <T>(gen: Generator<void, T>): T => {
  for (;;) {
    const s = gen.next();
    if (s.done) return s.value;
  }
};
const firstOf = (hall: string) => lookup.cells.filter((c) => c.hall === hall);
const space = (booth: string, day = '29'): Stop => {
  const c = lookup.cells.find((x) => x.booth === booth)!;
  return { id: spaceId(day, booth), kind: 'space', when: day, hall: c.hall, x: c.x, y: c.y, booth, name: '' };
};
const corp = (booth: string): Stop => {
  const [hall, x, y] = site.officialPositions[booth];
  return { id: booth, kind: 'corp', when: '29', hall, x, y, booth, name: '' };
};
const gate = (code: string): Stop => {
  const g = gateBy(code)!;
  return { id: 'entry/29', kind: 'gate', when: '29', hall: g.hall, x: g.x, y: g.y, booth: `@${code}`, name: '', gate: g };
};
const sample = (hall: string, at: number) => {
  const open = firstOf(hall).filter((c) => !['き', 'イ', 'N', 'O'].includes(c.block));
  return space(open[Math.floor((open.length - 1) * at)].booth);
};

test('路径解析:H / V / L 与偏移', () => {
  assert.deepEqual(pathPoints('M0 0H10V5L3 7Z', 100, 1), [[100, 1], [110, 1], [110, 6], [103, 8]]);
});

/** 折线上每个点都落在可走的格子里,且相邻拐点之间是直的 */
function assertWalkable(g: Grid, pts: XY[]) {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [a, b] = [pts[k], pts[k + 1]];
    assert.ok(a[0] === b[0] || a[1] === b[1], '只走横竖');
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / STEP;
    for (let s = 0; s <= n; s++) {
      const x = (a[0] + ((b[0] - a[0]) * s) / (n || 1) - g.left) / STEP;
      const y = (a[1] + ((b[1] - a[1]) * s) / (n || 1) - g.top) / STEP;
      assert.equal(g.open[y * g.W + x], 1, `(${x}, ${y}) 穿过了障碍`);
    }
  }
}

test('栅格:桌位内部不可走,边框一圈不可走', () => {
  const tables = tablesOn(lookup, '29');
  const g = buildGrid('east', tables);
  for (const t of tables.filter((t) => t.sheet === 'east').slice(0, 300)) {
    const x = Math.round((t.box.x + t.box.w / 2 - g.left) / STEP);
    const y = Math.round((t.box.y + t.box.h / 2 - g.top) / STEP);
    assert.equal(g.open[y * g.W + x], 0, t.code);
  }
  for (let i = 0; i < g.W; i++) assert.ok(!g.open[i] && !g.open[(g.H - 1) * g.W + i]);
  for (let j = 0; j < g.H; j++) assert.ok(!g.open[j * g.W] && !g.open[j * g.W + g.W - 1]);
});

for (const hall of ['e1', 'e2', 'e3', 'e7', 'w1', 'w2', 's1', 's2']) {
  test(`同馆寻路:${hall} 两张桌之间沿通道走得通`, () => {
    const grid = gridsFor(lookup, '29');
    const pts = run(walkSteps(grid(sheetOf(hall)), sample(hall, 0.15), sample(hall, 0.85)));
    assert.ok(pts.length >= 2);
    assertWalkable(grid(sheetOf(hall)), pts);
  });
}

test('企业区:西 3/4 与南 3/4 之间走得通', () => {
  const grid = gridsFor(lookup, '29');
  const west = Object.entries(site.officialPositions).find(([, p]) => p[0] === 'w')![0];
  const south = Object.entries(site.officialPositions).find(([, p]) => p[0] === 's')![0];
  const pts = run(walkSteps(grid('corp'), corp(west), corp(south)));
  assert.ok(pts.length >= 2);
  assertWalkable(grid('corp'), pts);
});

test('每个票种的默认入场门都能走到对应区里的一站', () => {
  const grid = gridsFor(lookup, '29');
  for (const ticket of TICKETS) {
    for (const target of [sample('e2', 0.5), sample('w1', 0.5), corp('1111')]) {
      const route = planTour([target], { '29': ticket } as Tickets, {});
      const leg = run(legSteps(grid, route[0], route[1]));
      assert.ok(leg.complete, `${ticket} -> ${target.booth}`);
    }
  }
});

test('跨区:出发区、连通线、到达区三段;方向随行走方向', () => {
  const grid = gridsFor(lookup, '29');
  const leg = run(legSteps(grid, sample('e2', 0.5), corp('1111')));
  assert.ok(leg.complete);
  assert.equal(leg.walks.length, 2);
  assert.deepEqual(leg.bridge, bridgeBetween('east', 'corp'));
  assert.deepEqual(bridgeBetween('corp', 'east'), [...bridgeBetween('east', 'corp')].reverse());
  assert.deepEqual(bridgeBetween('ws', 'east'), [...bridgeBetween('east', 'ws')].reverse());
  assert.deepEqual(bridgeBetween('ws', 'corp'), [...bridgeBetween('corp', 'ws')].reverse());
  assert.deepEqual(bridgeBetween('ws', 'ws'), []);
});

test('走不通时不编路线:未知桌号返回空且标记为不完整', () => {
  const grid = gridsFor(lookup, '29');
  const leg = run(legSteps(grid, sample('e2', 0.5), { ...sample('e2', 0.6), booth: '不存在' }));
  assert.deepEqual(leg, { walks: [], bridge: [], complete: false });
});

test('取消分片执行后,栅格上的终点标记被复原', async () => {
  const grid = gridsFor(lookup, '29');
  const g = grid('east');
  const before = g.open.slice();
  let calls = 0;
  const out = await runSliced(walkSteps(g, sample('e1', 0.05), sample('e7', 0.95)), () => ++calls > 4, 0, async () => {});
  assert.equal(out, null);
  assert.deepEqual(g.open, before);
});

test('分片:一次同步占用有上限(期间多次让出)', async () => {
  const g = gridsFor(lookup, '29')('east');
  let pauses = 0;
  const pts = await runSliced(walkSteps(g, sample('e1', 0.05), sample('e7', 0.95)), () => false, 0, async () => void pauses++);
  assert.ok(pts!.length >= 2);
  assert.ok(pauses >= 5, `只让出了 ${pauses} 次`);
});

// ---- 站点与排序 ----

const event = (patch: Partial<EventRecord>): EventRecord => ({
  id: 'e', hall: 'circle', booth: '', brand: '', coser: '', character: '', state: 'confirmed', notes: '', source: '', profile: '', reference: '',
  photo: '', characterImage: '', photoLabel: '', characterImageLabel: '', dates: ['30'], slots: [], updatedAt: '', ...patch,
});
const place = (id: string, kind: Place['kind'], booth: string, hall: string): Place => ({ id, kind, booth, hall, name: id, original: '', entries: [event({ id, hall, booth })] });
const places = [place('c1', 'circle', '南 s44ab', 'circle'), place('west3-1111', 'corp', '1111', 'west3'), place('east8', 'area', '', 'east8'), place('c2', 'circle', '西1 め13ab', 'circle')];
const candidates = (ids: string[], day = '30') => tourCandidates({ ids: new Set(ids), day, cells: lookup.cells, directory: loadDirectory(day), places, placeName: (p) => p.name });

test('收藏 -> 站点:只取当天的桌位,企业展台三天通用', () => {
  const day30 = candidates(['space/30/s44', 'space/29/ア01', 'west3-1111']);
  assert.deepEqual(day30.stops.map((s) => s.booth).sort(), ['1111', 's44']);
  assert.deepEqual(candidates(['space/30/s44', 'west3-1111'], '31').stops.map((s) => s.booth), ['1111']);
});

test('收藏 -> 站点:同一张桌既收藏了桌位又收藏了 Coser 摊位记录,只算一站', () => {
  assert.equal(candidates(['space/30/s44', 'c1']).stops.length, 1);
  assert.deepEqual(candidates(['c1']).stops.map((s) => s.id), ['space/30/s44']);
});

test('收藏 -> 站点:没有坐标的列为未排入;不在当天的记录不算;当天停开的区块不算', () => {
  assert.deepEqual(candidates(['east8']).unplaced, ['east8']);
  assert.deepEqual(candidates(['c2'], '29'), { stops: [], unplaced: [] });
  assert.equal(candidates(['space/31/イ01'], '31').stops.length, 0);
});

const mixed = () => [sample('w1', 0.2), sample('e2', 0.8), corp('1111'), sample('e2', 0.1), sample('e1', 0.5), sample('s1', 0.4), sample('e2', 0.5), sample('w1', 0.9)];

test('排序:第一项是入场口,每个收藏恰好一站,序号连续', () => {
  const route = planTour(mixed(), defaultTickets, {});
  assert.equal(route[0].kind, 'gate');
  assert.deepEqual(route.slice(1).map((s) => s.order), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(route.slice(1).map((s) => s.booth).sort(), mixed().map((s) => s.booth).sort());
});

test('排序:同一馆的站连续,同一区的馆连续(不来回跨馆跨层)', () => {
  for (const ticket of TICKETS) {
    const stops = planTour(mixed(), { '29': ticket } as Tickets, {}).slice(1);
    const runs = (keys: string[]) => keys.filter((k, i) => k !== keys[i - 1]);
    const halls = runs(stops.map((s) => s.hall));
    assert.equal(halls.length, new Set(halls).size, `${ticket}: ${halls}`);
    const sheets = runs(stops.map((s) => sheetOf(s.hall)));
    assert.equal(sheets.length, new Set(sheets).size, `${ticket}: ${sheets}`);
  }
});

test('排序:结果与收藏的先后无关', () => {
  assert.deepEqual(planTour(mixed(), defaultTickets, {}), planTour(mixed().reverse(), defaultTickets, {}));
});

test('入场口:东区票从东区门进,西南早入场从 W05,手选的门优先', () => {
  const stops = [sample('w1', 0.5), sample('e2', 0.5)];
  assert.equal(planTour(stops, { '29': 'amEast' } as Tickets, {})[0].booth, '@G11');
  assert.equal(planTour(stops, { '29': 'earlyWest' } as Tickets, {})[0].booth, '@W05');
  assert.equal(planTour(stops, { '29': 'amWest' } as Tickets, {})[0].booth, '@G10');
  assert.equal(planTour(stops, defaultTickets, { '29': GATES.find((g) => g.code === 'S03') })[0].booth, '@S03');
  assert.equal(planTour([], defaultTickets, {}).length, 0);
});

test('排序:东区票先逛东区,西侧票先逛西南区', () => {
  const stops = [sample('w1', 0.5), sample('e2', 0.5)];
  assert.equal(planTour(stops, { '29': 'amEast' } as Tickets, {})[1].hall, 'e2');
  assert.equal(planTour(stops, { '29': 'amWest' } as Tickets, {})[1].hall, 'w1');
});
