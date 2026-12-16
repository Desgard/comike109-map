import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventImageSource, placeImageSource, portraitSource, sourceFromImageUrl, sourceName } from '../src/lib/imageSource';
import type { Profile } from '../src/lib/profiles';
import { site } from '../src/lib/site';
import { STRINGS } from '../src/lib/i18n';
import type { EventRecord } from '../src/lib/types';

const event = (over: Partial<EventRecord>): EventRecord => ({
  id: 'e', hall: '', booth: '', brand: '', coser: 'Someone', character: '', state: 'confirmed', notes: '', source: '', profile: '', reference: '',
  photo: '', characterImage: '', photoLabel: '', characterImageLabel: '', dates: [], slots: [], updatedAt: '', ...over,
});
const person = (over: Partial<Profile>): Profile => ({ key: 'zz-test', name: 'zz-test', events: [], homepage: '', ...over });
const media = 'https://pbs.twimg.com/media/abc.jpg';
const avatar = 'https://pbs.twimg.com/profile_images/1/abc_400x400.jpg';

test('图片地址里自带来源:转存的 X 头像、Bluesky、YouTube 缩略图', () => {
  assert.equal(sourceFromImageUrl('https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/portrait-x/ayanon_usami-32abbdf653d9.webp'), 'https://x.com/ayanon_usami');
  assert.equal(sourceFromImageUrl('https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:abc123/bafk'), 'https://bsky.app/profile/did:plc:abc123');
  assert.equal(sourceFromImageUrl('https://i.ytimg.com/vi/aDjLXFAgsmA/hqdefault.jpg'), 'https://www.youtube.com/watch?v=aDjLXFAgsmA');
  assert.equal(sourceFromImageUrl(media), '');
  assert.equal(sourceFromImageUrl('不是地址'), '');
});

test('内置回退头像用登记的出处页', () => {
  const [image, , credit] = Object.values(site.crossPlatformPortraits)[0];
  assert.equal(sourceFromImageUrl(image), credit);
  const [url, page] = Object.values(site.recentPublicAvatars)[0];
  assert.equal(sourceFromImageUrl(url), page);
});

test('X 头像对应记录里的 X 主页;没有主页就没有来源,不拿公告账号顶替', () => {
  const official = 'https://x.com/official/status/1';
  assert.equal(eventImageSource(avatar, event({ photo: avatar, photoLabel: 'X 头像', profile: 'https://x.com/someone', source: official })), 'https://x.com/someone');
  assert.equal(eventImageSource(avatar, event({ photo: avatar, photoLabel: '公开头像', source: official })), '');
});

test('本人的帖图只认本人发的帖', () => {
  const e = { photo: media, photoLabel: '本人 C109 公告照片', profile: 'https://x.com/SomeOne' };
  assert.equal(eventImageSource(media, event({ ...e, source: 'https://x.com/someone/status/12' })), 'https://x.com/someone/status/12');
  assert.equal(eventImageSource(media, event({ ...e, source: 'https://x.com/other/status/12' })), '');
  assert.equal(eventImageSource(media, event({ ...e, source: 'https://prtimes.jp/x' })), '');
});

test('官方图认官方账号的帖;说不清来历的参考图没有来源', () => {
  const base = { characterImage: media, profile: 'https://x.com/someone' };
  assert.equal(eventImageSource(media, event({ ...base, characterImageLabel: '官方角色图', source: 'https://x.com/ZZZ_JP/status/9' })), 'https://x.com/ZZZ_JP/status/9');
  assert.equal(eventImageSource(media, event({ ...base, characterImageLabel: '官方角色图', source: 'https://x.com/someone/status/9' })), '');
  assert.equal(eventImageSource(media, event({ ...base, characterImageLabel: '角色参考图', source: 'https://x.com/someone/status/9' })), '');
});

test('站点自己托管的图对应同域名的页面', () => {
  const url = 'https://sunbornjapan.co.jp/event/df2-c109/assets/cast/faelin.webp';
  const e = event({ characterImage: url, source: 'https://sunbornjapan.co.jp/event/df2-c109/', profile: 'https://x.com/kujoamani' });
  assert.equal(eventImageSource(url, e), 'https://sunbornjapan.co.jp/event/df2-c109/');
  const booth = 'https://booth.pximg.net/users/1/icon.jpg';
  assert.equal(eventImageSource(booth, event({ photo: booth, photoLabel: '本人 BOOTH 头像', source: 'https://x.com/a', profile: 'https://x.com/a' })), '');
});

test('合图在展台记录里找用了它的那一条;找不到就没有来源', () => {
  const rows = [event({ photo: avatar, photoLabel: 'X 头像' }), event({ photo: media, photoLabel: '官方宣传图', source: 'https://x.com/brand/status/3' })];
  assert.equal(placeImageSource(media, rows), 'https://x.com/brand/status/3');
  assert.equal(placeImageSource('https://pbs.twimg.com/media/other.jpg', rows), '');
});

test('Coser 头像:名录 photoSource 优先,其次出演记录,单一 X 账号只认 X 头像', () => {
  assert.equal(portraitSource(media, person({ photo: media, photoSource: 'https://x.com/a/status/5' })), 'https://x.com/a/status/5');
  const rows = [{ place: {} as never, event: event({ photo: avatar, photoLabel: 'X 头像', profile: 'https://x.com/someone' }) }];
  assert.equal(portraitSource(avatar, person({ events: rows })), 'https://x.com/someone');
  assert.equal(portraitSource(avatar, person({ photo: avatar, photoLabel: 'zz · X 头像', homepage: 'https://x.com/solo' })), 'https://x.com/solo');
  assert.equal(portraitSource(avatar, person({ photo: avatar, photoLabel: 'zz · 公开照片', homepage: 'https://x.com/solo' })), '');
  assert.equal(portraitSource(media, person({ photo: media, homepage: 'https://x.com/solo' })), '');
});

test('菜单里显示的去处', () => {
  assert.equal(sourceName('https://x.com/ZZZ_JP/status/9'), '@ZZZ_JP');
  assert.equal(sourceName('https://x.com/enako_cos'), '@enako_cos');
  assert.equal(sourceName('https://www.sunbornjapan.co.jp/event/'), 'sunbornjapan.co.jp');
  assert.equal(sourceName(''), '');
});

test('看图菜单四语齐全,且不出现作品名', () => {
  for (const t of Object.values(STRINGS)) {
    for (const key of ['imageHint', 'imageActions', 'imageOpenToSave', 'imageSaveNote', 'imageOpenSource', 'imageCancel', 'imageOpenFailed', 'imageSave', 'imageSaving', 'imageSaved', 'imageSaveDenied', 'imageDownloadFailed', 'imageSaveFailed'] as const) {
      assert.ok(t[key], key);
      assert.doesNotMatch(t[key], /龙珠|Dragon Ball|ドラゴンボール|드래곤볼/i);
    }
  }
});
