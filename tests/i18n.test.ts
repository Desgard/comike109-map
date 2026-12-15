import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { detectLang, fixedLabel, LANGS, parseLang, placeName, STRINGS, timingText } from '../src/lib/i18n';
import { buildPlaces, parseDataset, zoneName } from '../src/lib/model';
import { site } from '../src/lib/site';

const data = parseDataset(snapshot);
const places = buildPlaces(data.events);

test('默认语言:中、日跟随系统,其他用英文', () => {
  assert.equal(detectLang('zh-Hans-JP'), 'zh');
  assert.equal(detectLang('zh_TW'), 'zh');
  assert.equal(detectLang('ja_JP'), 'ja');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang('ko-KR'), 'en');
  assert.equal(detectLang(undefined), 'en');
});

test('固定标签都有英日译名', () => {
  const fixed = [
    ...Object.values(site.zones),
    ...Object.values(site.areas).map((a) => a.name),
    ...Object.values(site.circleNames),
    ...site.sources.map(([label]) => label),
    ...data.events.filter((e) => e.id.startsWith('perks-')).map((e) => e.character),
    ...places.map((p) => zoneName(p.hall)),
  ];
  // 庭园的日文写作「庭園」,英文是 Garden,两者都和中文不同
  for (const s of fixed) assert.notEqual(fixedLabel('en', s), s, s);
});

test('时段文字和展台名随语言切换', () => {
  const event = data.events.find((e) => e.dates.length && !e.slots.length)!;
  assert.match(timingText('zh', event, ''), /时段待公布/);
  assert.match(timingText('en', event, ''), /Time TBA/);
  assert.match(timingText('ja', event, ''), /時間未発表/);
  const yostar = places.find((p) => p.booth === '1151')!;
  assert.equal(placeName('zh', yostar), '明日方舟：终末地');
  assert.equal(placeName('en', yostar), 'GRYPHLINE');
});

test('英文词条里不混中文', () => {
  const texts = Object.values(STRINGS.en).flatMap((v) =>
    typeof v === 'function' ? [String((v as (...a: unknown[]) => unknown)('1', 2))] : typeof v === 'object' ? Object.values(v).map(String) : [v],
  );
  for (const s of texts) assert.doesNotMatch(s, /\p{Script=Han}/u, s);
});

test('语言列表:每项用自己的语言名,存储值只认列表里的代码', () => {
  assert.deepEqual(LANGS.map(([, name]) => name).slice(0, 3), ['中文', 'English', '日本語']);
  for (const [code] of LANGS) assert.equal(parseLang(code), code);
  assert.equal(parseLang('xx'), undefined);
  assert.equal(parseLang(null), undefined);
});
