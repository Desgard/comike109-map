import assert from 'node:assert/strict';
import { test } from 'node:test';
import snapshot from '../src/data/snapshot.json';
import { LANGS, STRINGS } from '../src/lib/i18n';
import { parseDataset } from '../src/lib/model';
import { boothPresence, hasPresence, presenceText } from '../src/lib/presence';
import type { EventRecord } from '../src/lib/types';

const base: EventRecord = {
  id: 'circle-x', hall: 'circle', booth: '西1 め13ab', brand: '', coser: 'A', character: '', state: 'confirmed', notes: '',
  source: 'https://x.com/someone/status/2132383588540940467', profile: '', reference: '', photo: '', characterImage: '',
  photoLabel: '', characterImageLabel: '', dates: ['30'], slots: [], updatedAt: '',
};
const e = (patch: Partial<EventRecord>): EventRecord => ({ ...base, ...patch });

test('结构化时段:起止与仅开始', () => {
  assert.deepEqual(boothPresence(e({ slots: ['30 13:00-15:30', '30 16:00'] })), [{ day: '30', start: '13:00', end: '15:30' }, { day: '30', start: '16:00' }]);
});

test('备注里的本人公开时段行', () => {
  assert.deepEqual(boothPresence(e({ notes: '说明\n本人公开在摊时段：12/30 上午。\n本人公开在摊时段：12/30 傍晚 · 頒布' })), [
    { day: '30', part: 'am' }, { day: '30', part: 'evening', activity: 'distribute' },
  ]);
});

test('不推断:随意文字、格式不对的时段、不在出展日期里的日子都不显示', () => {
  assert.deepEqual(boothPresence(e({ notes: '下午大概会在摊位' })), []);
  assert.deepEqual(boothPresence(e({ slots: ['30 下午', '30 25:00'] })), []);
  assert.deepEqual(boothPresence(e({ slots: ['29 13:00-15:00'] })), []);
  assert.deepEqual(boothPresence(e({ notes: '本人在摊时段待公布' })), []);
});

test('日期筛选', () => {
  const two = e({ dates: ['29', '30'], slots: ['29 11:00', '30 12:00'] });
  assert.deepEqual(boothPresence(two, '29'), [{ day: '29', start: '11:00' }]);
  assert.equal(hasPresence([two], '31'), false);
  assert.equal(hasPresence([two], '30'), true);
});

test('只认本人的单条帖子、已确认、同人摊、非寄售', () => {
  const slots = ['30 13:00'];
  for (const patch of [
    { source: 'https://x.com/someone' }, { source: 'https://comicmarket-labo.com/c109/circle/1/' }, { source: '' },
    { state: 'cancelled' }, { state: 'pending' }, { hall: 'west4' }, { booth: '' }, { character: '作品寄售' },
  ]) assert.deepEqual(boothPresence(e({ slots, ...patch })), [], JSON.stringify(patch));
  assert.equal(boothPresence(e({ slots, source: 'https://www.instagram.com/p/AbC_123/' })).length, 1);
});

test('桜群的早期公告:id、原帖、备注原句都对上才显示', () => {
  const real = parseDataset(snapshot).events.find((x) => x.id === 'circle-sakuragun-d2')!;
  assert.deepEqual(boothPresence(real), [{ day: '30', part: 'pm', activity: 'signSale' }]);
  assert.deepEqual(boothPresence(real, '29'), []);
  assert.deepEqual(boothPresence({ ...real, notes: '公告已更新' }), []);
  assert.deepEqual(boothPresence({ ...real, source: base.source }), []);
});

test('四语文字', () => {
  const p = { day: '30', part: 'pm', activity: 'signSale' } as const;
  assert.equal(presenceText(p, STRINGS.zh.presence), '12/30 下午 · 签售');
  assert.equal(presenceText(p, STRINGS.en.presence), '12/30 afternoon · signing');
  for (const [lang] of LANGS) {
    assert.match(presenceText({ day: '29', start: '13:00', end: '15:00' }, STRINGS[lang].presence), /^12\/29 13:00–15:00$/);
    assert.match(presenceText({ day: '29', start: '13:00' }, STRINGS[lang].presence), /13:00/);
  }
});
