import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { detectLang, fixedLabel, LANGS, parseLang, placeName, STRINGS, timingText } from '../src/lib/i18n';
import { personKeys, sortBy } from '../src/lib/search';
import { buildPlaces, parseDataset, zoneName } from '../src/lib/model';
import { site } from '../src/lib/site';

const data = parseDataset(snapshot);
const places = buildPlaces(data.events);

test('默认语言:中、日、韩跟随系统,其他用英文', () => {
  assert.equal(detectLang('zh-Hans-JP'), 'zh');
  assert.equal(detectLang('zh_TW'), 'zh');
  assert.equal(detectLang('ja_JP'), 'ja');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang('ko-KR'), 'ko');
  assert.equal(detectLang('ko_KR'), 'ko');
  assert.equal(detectLang('fr-FR'), 'en');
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
  // slogan 是品牌口号,四种语言保持原文
  const texts = Object.entries(STRINGS.en).filter(([k]) => k !== 'slogan').map(([, v]) => v).flatMap((v) =>
    typeof v === 'function' ? [String((v as (...a: unknown[]) => unknown)('1', 2))] : typeof v === 'object' ? Object.values(v).map(String) : [v],
  );
  for (const s of texts) assert.doesNotMatch(s, /\p{Script=Han}/u, s);
});

test('语言列表:每项用自己的语言名,存储值只认列表里的代码', () => {
  assert.deepEqual(LANGS.map(([, name]) => name), ['中文', 'English', '日本語', '한국어']);
  for (const [code] of LANGS) assert.equal(parseLang(code), code);
  assert.equal(parseLang('xx'), undefined);
  assert.equal(parseLang(null), undefined);
});

test('四种语言的词条键完全一致,函数词条参数个数一致', () => {
  const keys = (o: object) => Object.keys(o).sort();
  for (const lang of ['en', 'ja', 'ko'] as const) {
    assert.deepEqual(keys(STRINGS[lang]), keys(STRINGS.zh), lang);
    for (const [k, v] of Object.entries(STRINGS.zh)) {
      const other = (STRINGS[lang] as Record<string, unknown>)[k];
      assert.equal(typeof other, typeof v, `${lang}.${k}`);
      if (typeof v === 'function') assert.equal((other as (...a: never[]) => void).length, (v as (...a: never[]) => void).length, `${lang}.${k}`);
      if (Array.isArray(v)) assert.equal((other as unknown[]).length, v.length, `${lang}.${k}`);
      else if (v && typeof v === 'object') assert.deepEqual(keys(other as object), keys(v), `${lang}.${k}`);
    }
  }
});

test('韩语词条:不留中文/日文假名,函数词条能正常调用', () => {
  const call = (v: unknown): string[] => {
    if (typeof v === 'function') {
      const fn = v as (...a: unknown[]) => unknown;
      return [String(fn('29', '30', 'west', true, '1', 'x')), String(fn(3, 2)), String(fn('', 1))];
    }
    if (Array.isArray(v)) return v.map(String);
    if (v && typeof v === 'object') return Object.values(v).flatMap((x) => (Array.isArray(x) ? x.map(String) : [String(x)]));
    return [String(v)];
  };
  // 应用名、スペース符号示例、区名属于原文,先剔除再检查假名
  const allowed = /コ米ケ|ア01|ね42|き|イ·N·O/gu;
  for (const [k, v] of Object.entries(STRINGS.ko)) {
    for (const s of call(v)) assert.doesNotMatch(s.replace(allowed, ''), /[\u3040-\u30ff]/u, `${k}: ${s}`);
  }
  assert.equal(STRINGS.ko.weekday['29'], '화');
  for (const lang of ['zh', 'ja'] as const) assert.deepEqual(STRINGS[lang].weekday, { '29': '火曜', '30': '水曜', '31': '木曜' });
  assert.deepEqual(STRINGS.en.weekday, { '29': 'Tue', '30': 'Wed', '31': 'Thu' });
  assert.equal(STRINGS.ko.rosterCount(3), '3명');
});

test('韩语固定标签:有韩文译名,没有的回退英文', () => {
  assert.equal(fixedLabel('ko', '西 3 馆'), '서3홀');
  assert.equal(fixedLabel('ko', '不在表里'), '不在表里');
  for (const s of Object.values(site.zones)) assert.notEqual(fixedLabel('ko', s), s, s);
});

test('韩文名字参与排序不崩', () => {
  const keys = ['가나다', 'ABC', '한국어', 'あい'].map((n) => personKeys(n));
  for (const mode of ['az', 'kana'] as const) {
    assert.equal(sortBy(keys, (k) => k, mode).length, keys.length);
  }
});
