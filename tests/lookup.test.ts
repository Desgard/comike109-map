import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { DIRECTORY, GENRES } from '../src/data/lookup/directory';
import { buildCells, CELL, circleCode, hitCell, loadDirectory, loadLookup, openOn, parsePins, parseQuery, parseSpaceId, searchSpaces, spaceId, spacesOn } from '../src/lib/lookup';
import { buildPlaces, parseDataset } from '../src/lib/model';
import { arrivalLink, defaultTickets, direction, gateBy, GATES, legsIn, planRoute, sheetOf, type Stop, world } from '../src/lib/route';

const places = buildPlaces(parseDataset(snapshot).events);
const { grid, cells, sizes } = loadLookup();

test('网格:8 个同人馆都有桌位,编号不重复,坐标在馆内', () => {
  assert.deepEqual(Object.keys(grid).sort(), ['e1', 'e2', 'e3', 'e7', 's1', 's2', 'w1', 'w2']);
  assert.ok(cells.length > 3000, `共 ${cells.length} 个桌位`);
  const seen = new Set<string>();
  for (const c of cells) {
    const [w, h] = grid[c.hall];
    assert.ok(c.x >= 0 && c.x <= w && c.y >= 0 && c.y <= h, `${c.booth} 在馆外`);
    assert.ok(!seen.has(c.booth), `${c.booth} 重复`);
    seen.add(c.booth);
  }
  assert.ok(Object.keys(sizes).length > 50);
});

test('插值:两个锚点之间按直线分布,缺号跳过', () => {
  const g = { x1: [100, 100, { ア: [[[1, 10, 10], [5, 50, 10]], [3]] }] } as never;
  const list = buildCells(g);
  assert.deepEqual(list.map((c) => c.booth + ':' + c.x), ['ア01:10', 'ア02:20', 'ア04:40', 'ア05:50']);
  assert.deepEqual(list.map((c) => c.y), [10, 10, 10, 10]);
});

test('开放区块:30 日没有き,31 日没有イ、N、O', () => {
  assert.equal(openOn('き', '30'), false);
  assert.equal(openOn('き', '29'), true);
  for (const b of ['イ', 'N', 'O']) assert.equal(openOn(b, '31'), false);
  assert.equal(openOn('ア', '31'), true);
});

test('名录:每天都能解析,社团编号还原,分类对得上', () => {
  for (const day of ['29', '30', '31']) {
    const dir = loadDirectory(day);
    assert.ok(dir.size > 4000, `${day} 日 ${dir.size} 个摊位`);
    const first = [...dir.values()][0][0];
    assert.ok(first.id > 24_000_000 && first.id < 24_100_000);
    assert.ok(first.brand && first.author && GENRES.includes(first.genre));
  }
  // 笔名和社团名相同的行,压缩时省略,读出来要还原
  assert.ok(DIRECTORY['29'].length > 100000);
});

test('名录小样本:笔名省略时还原为社团名', async () => {
  const { parseDirectory } = await import('../src/lib/lookup');
  const map = parseDirectory('ア01\ta¦サークル¦¦0¦2a\tb¦別名¦ペン¦1¦ff', ['ゲーム', '創作']);
  assert.deepEqual(map.get('ア01'), [
    { suffix: 'a', brand: 'サークル', author: 'サークル', genre: 'ゲーム', id: 24_000_042 },
    { suffix: 'b', brand: '別名', author: 'ペン', genre: '創作', id: 24_000_255 },
  ]);
});

test('桌位目录:合并名录和本站已核实的同人摊位,按日过滤', () => {
  const day = '30';
  const spaces = spacesOn(cells, loadDirectory(day), places, day);
  assert.ok(spaces.length > 3000 && spaces.length < cells.length + 1);
  assert.ok(spaces.every((s) => openOn(s.block, day)));
  assert.ok(spaces.every((s) => s.id === spaceId(day, s.booth)));
  const withCoser = spaces.filter((s) => s.places.length);
  assert.ok(withCoser.length >= 10, `有 ${withCoser.length} 个桌位带本站记录`);
  for (const s of withCoser) assert.equal(circleCode(s.places[0].booth), s.booth);
  assert.ok(spaces.some((s) => s.circles.length > 1), '有 a/b 两个社团共用的桌位');
});

test('搜索:桌位号(带馆名前缀、省略前导零)精确命中,单个假名按区块,文字按名称', () => {
  const spaces = spacesOn(cells, loadDirectory('29'), places, '29');
  assert.equal(parseQuery('东2 ア1').code, 'ア01');
  assert.equal(parseQuery('ア').block, 'ア');
  assert.equal(parseQuery('サークル').code, '');
  assert.equal(searchSpaces(spaces, 'ア1')[0]?.booth, 'ア01');
  assert.equal(searchSpaces(spaces, 'ア01ab')[0]?.booth, 'ア01');
  assert.equal(searchSpaces(spaces, 'ア1').length, 1);
  const block = searchSpaces(spaces, 'ア');
  assert.ok(block.length > 20 && block.every((s) => s.block === 'ア'));
  const sample = spaces.find((s) => s.circles[0]?.brand.length > 3)!;
  assert.ok(searchSpaces(spaces, sample.circles[0].brand).some((s) => s.booth === sample.booth));
  assert.deepEqual(searchSpaces(spaces, '   '), []);
});

test('点选:取容差内最近的桌位', () => {
  const list = [{ x: 10, y: 10 }, { x: 20, y: 10 }];
  assert.equal(hitCell(list, 11, 10), list[0]);
  assert.equal(hitCell(list, 16, 10), list[1]);
  assert.equal(hitCell(list, 100, 100), null);
  assert.ok(CELL > 0);
});

test('收藏编号和标签点只收合法值', () => {
  assert.deepEqual(parseSpaceId('space/30/ア01'), { day: '30', booth: 'ア01' });
  assert.equal(parseSpaceId('space/28/ア01'), null);
  assert.equal(parseSpaceId('place-1'), null);
  const pins = parsePins(JSON.stringify([{ key: 'a', side: 'w1', name: '集合', x: 1, y: 2 }, { key: 'b', side: 'x9', name: 'bad', x: 1, y: 2 }, { key: 'c', side: 'e2', name: 'n', x: NaN, y: 1 }, null]));
  assert.deepEqual(pins.map((p) => p.key), ['a']);
  assert.deepEqual(parsePins('坏的'), []);
  assert.deepEqual(parsePins(null), []);
});

const stop = (id: string, hall: string, x: number, y: number, when = '29', kind: Stop['kind'] = 'space'): Stop => ({ id, kind, when, hall, x, y, booth: id, name: id });

test('路线:入场口开头,同馆先走完再换馆,按天分开', () => {
  const route = planRoute(
    [stop('a', 'e2', 300, 100), stop('b', 'e3', 50, 50), stop('c', 'e2', 100, 100), stop('d', 'e2', 200, 100, '30')],
    defaultTickets,
    {},
  );
  assert.deepEqual(route.map((s) => s.id), ['entry/29', 'b', 'c', 'a', 'entry/30', 'd']);
  assert.deepEqual(route.map((s) => s.order), [undefined, 1, 2, 3, undefined, 4]);
  assert.equal(route[0].kind, 'gate');
});

test('入场口:东区票走 G11,只去企业区走 W05,否则 G10;可手动改起点', () => {
  const west = planRoute([stop('a', 'w1', 1, 1)], defaultTickets, {});
  assert.equal(west[0].gate?.code, 'G10');
  assert.equal(planRoute([stop('a', 'w1', 1, 1)], { ...defaultTickets, '29': 'amEast' }, {})[0].gate?.code, 'G11');
  assert.equal(planRoute([stop('a', 'w', 1, 1, '29', 'corp')], defaultTickets, {})[0].gate?.code, 'W05');
  assert.equal(planRoute([stop('a', 'w1', 1, 1)], defaultTickets, { '29': gateBy('S03') })[0].gate?.code, 'S03');
});

test('门编号唯一,前 17 个是手册上的出入口', () => {
  assert.equal(new Set(GATES.map((g) => g.code)).size, GATES.length);
  assert.equal(GATES.filter((g) => g.official).length, 17);
  assert.equal(gateBy('G10')?.hall, 'w1');
  assert.equal(gateBy('G12')?.hall, 'e1');
});

test('指引:同馆、换馆、换区(东西通道/换层)、换天', () => {
  const e2 = stop('a', 'e2', 1, 1);
  assert.equal(direction(e2, stop('b', 'e2', 2, 2)).kind, 'sameHall');
  assert.equal(direction(e2, stop('b', 'e3', 2, 2)).kind, 'hall');
  const toWest = direction(e2, stop('b', 'w1', 2, 2));
  assert.ok(toWest.kind === 'sheet' && toWest.viaEast && !toWest.level && toWest.gate.code === 'G10');
  const toCorp = direction(stop('a', 'w1', 1, 1), stop('b', 'w', 2, 2));
  assert.ok(toCorp.kind === 'sheet' && toCorp.level && toCorp.gate.code === 'W05');
  assert.equal(direction(e2, stop('b', 'e2', 2, 2, '30')).kind, 'nextDay');
  assert.equal(direction(e2, undefined).kind, 'end');
  assert.equal(arrivalLink(e2, stop('b', 'e3', 1, 1)), null);
});

test('联图坐标:东 7 旋转 180°,三个层区分开', () => {
  assert.deepEqual(world('e7', 0, 0), [-550 + 505, 483 + 626]);
  assert.deepEqual(world('e2', 5, 5), [401, 5]);
  assert.equal(sheetOf('e8'), 'east');
  assert.equal(sheetOf('s2'), 'ws');
  assert.equal(sheetOf('s'), 'corp');
});

test('路线只画同馆内的相邻两站', () => {
  const route = planRoute([stop('a', 'e2', 100, 100), stop('b', 'e2', 120, 100), stop('c', 'e3', 1, 1)], defaultTickets, {});
  assert.equal(legsIn(route, 'e2', '29').length, 1);
  assert.equal(legsIn(route, 'e3', '29').length, 0);
});
