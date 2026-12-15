import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changelog, releasedVersions } from '../src/lib/changelog';
import { LANGS } from '../src/lib/i18n';
import { compareVersions } from '../src/lib/update';

test('更新历史:版本号唯一,数据文件本身按版本倒序', () => {
  for (let i = 1; i < changelog.length; i++) assert.ok(compareVersions(changelog[i - 1].version, changelog[i].version) > 0, changelog[i].version);
});

test('更新历史:每条四种语言齐全,条数一致,没有空行', () => {
  const langs = LANGS.map(([code]) => code).sort();
  for (const e of changelog) {
    assert.match(e.version, /^\d+\.\d+\.\d+$/);
    assert.deepEqual(Object.keys(e.notes).sort(), langs, e.version);
    for (const lang of langs) {
      const notes = e.notes[lang as keyof typeof e.notes];
      assert.equal(notes.length, e.notes.zh.length, `${e.version} ${lang}`);
      assert.ok(notes.length > 0 && notes.every((n) => n.trim()), `${e.version} ${lang}`);
    }
  }
});

test('更新历史:已发布条目有日期,草稿不显示', () => {
  const shown = releasedVersions();
  assert.ok(shown.some((e) => e.version === '1.8.5') && shown.at(-1)?.version === '1.1.1');
  for (const e of shown) assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, e.version);
  const notes = changelog[0].notes;
  const sample = [{ version: '1.9.0', date: '', draft: true, notes }, { version: '1.8.5', date: '2026-12-16', notes }, { version: '1.10.0', date: '2026-12-20', notes }];
  assert.deepEqual(releasedVersions(sample).map((e) => e.version), ['1.10.0', '1.8.5']);
});
