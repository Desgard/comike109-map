// 界面文字:中文 / English / 日本語。纯函数,tests/ 覆盖。
// 展台名、Coser 名、角色名保持原文;数据里的说明性文字(公告备注、图片说明等)没有译文,照原样显示。
import { chineseRole, roleLabel, timing } from './model';
import type { EventRecord, Place } from './types';

export type Lang = 'zh' | 'en' | 'ja';
export const LANGS: [Lang, string][] = [['zh', '中文'], ['en', 'English'], ['ja', '日本語']];

/** 系统语言代码(如 zh-Hans-JP、ja_JP)→ 界面语言;中、日以外用英文 */
export const detectLang = (locale: string | undefined): Lang => (/^zh\b|^zh_/i.test(locale ?? '') ? 'zh' : /^ja\b|^ja_/i.test(locale ?? '') ? 'ja' : 'en');

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

const zh = {
  sep: '、',
  // 标签栏与页头
  tabBooths: '展台', tabMap: '地图', tabFavorites: '收藏', tabInfo: '资料',
  viewBooths: '展台', viewCast: '出演', viewRoster: '名单',
  offlinePrefix: '离线 ', updated: (time: string) => `更新 ${time}`,
  // 日期
  allDays: '三天', overview: '总览',
  weekday: { '29': '周二', '30': '周三', '31': '周四' } as Record<string, string>,
  dayTitle: { '29': '12/29 · 第一天', '30': '12/30 · 第二天', '31': '12/31 · 第三天' } as Record<string, string>,
  dateTba: '日期待公布', timeTba: '时段待公布', dateTimeTba: '日期／时段待公布',
  // 筛选与排序
  allHalls: '全部馆', westHalls: '西馆', southHalls: '南馆', otherHalls: '摄影区/同人',
  allTypes: '全部类型', all: '全部', cosAppearance: 'COS 出演', free: '无料', groupPhoto: '合照', instantPhoto: '拍立得', liveEvent: '现场活动', purchaseBonus: '购买特典', event: '活动', bonus: '特典',
  byHall: '按展馆', boothAz: '企业 A–Z', boothKana: '企业五十音', coserAz: 'Coser A–Z', coserKana: 'Coser 五十音',
  kanaNote: '没有可靠日文读音的名字排在末尾。',
  // 搜索
  searchAll: '展台/Coser/角色,中日英都行', searchRoster: '艺名、罗马字或账号', clearSearch: '清除搜索',
  suggestions: '联想结果', noSuggestions: '没有联想结果,可换用简称、罗马字或展台编号', closeSuggestions: '收起联想',
  kindBooth: '展台', kindArea: '摄影区', kindCoser: 'Coser', kindRole: '角色', unconfirmed: '出展待核实',
  // 列表
  sectionRoster: 'Coser 名单', sectionCast: '出演阵容', sectionCorp: (mode: 'az' | 'kana') => `企业展台 · ${mode === 'az' ? 'A–Z' : '五十音'}`, sectionOther: '公开拍摄区及其他',
  emptyRoster: '没有符合条件的 Coser', emptyList: '没有符合条件的结果\n换个日期或类型试试',
  roleTba: '角色待公布', cosers: (n: number) => `COS ${n}人`, cosTba: 'COS待公布', eventBonus: '活动/特典',
  records: (n: number) => `${n} 项公开记录`, unverified: 'C109 待核实',
  openInMaps: (name: string) => `在 Google 地图中打开${name}`, catTap: '摸摸小猫', catLuck: '多点几下会有好运发生', gameTitle: '小猫快跑', gameStart: '点屏幕起跳,躲开障碍', gameJump: '跳跃', gamePaused: '已暂停,点屏幕继续', gameOver: '撞到啦', gameScore: (n: number) => `分数 ${n}`, gameBest: (n: number) => `最高分 ${n}`, gameAgain: '再来一局', gameExit: '退出', favorite: (name: string) => `收藏${name}`, unfavorite: (name: string) => `取消收藏${name}`,
  profileOf: (name: string) => `${name}的资料`,
  // 收藏
  favoritesTitle: '♥ 我的收藏', favoritesEmpty: '还没有收藏\n给展台或 Coser 点爱心\n收藏的展台会排出当天时间表',
  agendaTitle: (day: string) => `12/${day} 已公布时段(日本时间)`, boothsSection: '展台', coserSection: 'Coser', goneCoser: (name: string) => `${name}(资料暂未显示)`,
  // 地图
  photoAreas: '摄影区', legendFree: '无料/活动', marked: (n: number) => `标出 ${n} 个`,
  stillSearching: (query: string) => `列表的搜索「${query}」还在生效`, stillRegion: '列表的区域筛选还在生效', tapToClear: '点此清除',
  mapHint: '点展位看出演 · 示意图 · ', officialPdf: '官方配置图PDF ›',
  floorMap: (floor: string) => `${floor}展位图`, zoomIn: '放大', zoomOut: '缩小', fit: '看全图',
  // 展位弹窗
  half: '半屏', expand: '展开', close: '关闭', hasFree: '有无料', canPhoto: '可合照', seeBelow: '详情见下方按钮',
  noCos: '尚未公布 COS 出演。', noListDay: (day: string) => `12/${day} 暂无已确认名单。`, boothDetail: '查看展台详情',
  listTba: 'Coser 名单待公布', confirmed: '已确认', cancelled: '已取消',
  // 展台详情
  back: '返回', boothTitle: '展台详情', boothGone: '这个展台已不在最新资料里', showOnMap: '在地图上查看', officialList: '官方名录',
  noArrangement: '所选日期没有已公布的安排',
  emptyCos: '所选日期暂无已公布的\nCOS 出演资料', emptyFree: '所选日期暂无已核实的无料\n购买特典请看「活动」',
  emptyEvent: '所选日期暂无已核实的\n现场活动或购买特典', emptyPhoto: '所选日期暂无已核实的观众合照\n有 Coser 出演不等于能合照',
  roleLine: (role: string) => `角色 · ${role}`, tba: '待公布',
  officialPhoto: 'Coser 官方／本人公开照片', officialRoleImage: '官方角色参考图',
  linkSource: '原始公告', linkProfile: '人物主页', linkReference: '活动／角色参考',
  // Coser 资料
  coserTitle: 'Coser 资料', coserGone: '这位 Coser 已不在最新资料里', hasRecord: 'C109 已有公开出展记录', noRecord: 'C109 暂未确认出展',
  appearances: '▶ C109 公开出展 · 日本时间', noAnnouncement: '暂未找到本届公开出展公告', noneThisDay: '这一天暂无已确认出展。',
  undatedNote: '日期尚未公布的活动可在「三天总览」里看。', accounts: '本人公开账号', accountSources: '账号核实来源',
  sourceOf: (label: string) => `${label} 来源`, fromHomepage: '来自已核实的本人公开主页。', noAccounts: '暂未核实公开账号。',
  kindCircle: '同人摊位', kindCorp: '企业出演', kindPublic: '公开摄影区', kindPending: '待核实',
  circleSpot: (booth: string) => (booth ? `摊位 ${booth}` : '摊位待公布'), announcement: '出展原公告', roleSource: '活动／角色来源',
  showRoleImage: '查看角色参考图', searchRoleImage: '检索用角色参考图',
  // 图片
  notCached: '图片未缓存\n点此打开原图', tapToClose: (caption: string) => `${caption} · 点任意处关闭`,
  // 摄影区
  areaMap: (name: string) => `${name}地图`, parkNote: '禁止展开或使用灯架、三脚架和反光板;无更衣室。这里是位置示意,活动范围请以主办方原图为准。',
  areaNote: '拥挤时可能限制灯架、三脚架和反光板;开放时间可因天气和人流调整。', jstNote: '时间为日本时间。区域开放时间不代表 Coser 出场时间。',
  parkOriginal: '主办方地图原图', parkRules: '防灾公园活动与规则', comiketOriginal: 'Comiket 官方原图', photoGuide: '开放时段及拍摄指南',
  publicTimes: '已公开的 Coser 出场时间', noPublicTimes: '暂未收录地点明确的公开出场公告。', areaOffline: '官方区域图还没缓存到本机。联网打开一次,或在「资料」页预下载。',
  parkCaption: '防灾公园 · 位置示意(非比例)',
  parkLabels: ['有明入口', '有明医院', 'COS 广场', '南侧草地', '南口', '东南口', '东京 Big Sight 方向'],
  // 资料页
  infoTitle: '资料', language: '语言',
  eventDates: '2026/12/29~31', venue: '东京国际展示场', eventHours: '企业区 10:30~17:00,31日到16:00\n(日本时间)',
  dataTitle: '数据与离线', dataSummary: (time: string, n: number) => `资料更新 ${time} JST · ${n} 条`, using: (origin: string) => `当前使用:${origin}`,
  origin: { bundled: '安装包内置快照', cache: '本机缓存', network: '刚从网络取得' },
  offlineNote: '网络不可用,仍可浏览已有资料', syncedNote: '已与来源同步,打开期间每 90 秒检查一次',
  checking: '检查中…', checkData: '立即检查更新', downloading: (i: number, n: number) => `下载中 ${i}/${n}…`, cached: (ok: number, n: number) => `已缓存 ${ok}/${n} 张`,
  prefetch: (n: number) => `预下载全部图片(${n}张)`, prefetchHint: '会场网络很差,出发前请在 Wi-Fi 下点一次预下载。',
  luckyFollow: '点击关注会带来好运！', aboutAuthors: '关于作者', aboutAuthor: (name: string) => `关于${name}`, official: '官方资料', officialMap: '官方精确展位图',
  disclaimer: '非官方应用,与 Comic Market 准备会及各参展方无关。资料整理自公开公告,可能有误或过期,以官方公告和现场指引为准。图片版权归原权利人所有。\n字体:缝合像素字体 Fusion Pixel Font(SIL OFL 1.1)。',
  privacyTitle: '使用数据与隐私', privacy: '如果你同意,应用会把匿名的崩溃报告和使用统计(打开了哪类页面、使用时长、设备型号、系统版本、语言、大致地区、随机生成的标识)发给 Google Firebase,用来改进应用。不收集广告 ID、搜索内容和收藏内容。',
  consentTitle: '帮忙改进应用?', consentHint: '默认不收集。不同意也能使用全部功能,之后可以在「资料」页更改。', consentAllow: '同意发送', consentDeny: '不同意',
  shareData: '发送崩溃报告和使用统计', switchOn: '开启', switchOff: '关闭', privacyPolicy: '隐私政策', contact: '联系方式', reportIssue: 'GitHub Issues',
  // 应用内更新
  updatingPercent: (p: number) => `下载中 ${p}%`, installApk: '安装', updateTo: (v: string, mb: number) => `更新到 ${v}(${mb}MB)`,
  updateFailed: '下载或安装没成功,可重试或用浏览器下载', openDownloads: '打开下载页', version: (v: string) => `版本 ${v}`,
  newVersion: (v: string) => `发现新版 ${v}。安装时如提示未知来源,按系统指引允许一次即可;收藏会保留。`,
  checkVersion: '检查新版本', upToDate: '已经是最新版。', checkFailed: '检查失败,请稍后再试',
  // 名单:类型、日期、摊位、国籍、热度
  sortPopularity: 'X 粉丝数', rosterAllKinds: '全部', rosterCorp: '企业', rosterCircle: '同人', rosterKindLabel: '类型', rosterDayLabel: '出展日期',
  rosterBoothLabel: '摊位', rosterBoothAll: '全部同人摊位', rosterBoothPick: '选择同人摊位', rosterCountryLabel: '国籍', rosterCountryAll: '全部', unknownCountry: '未核实',
  country: (name: string) => name, rosterCount: (n: number) => `${n} 人`, popularityRank: (n: number) => `热度 #${n}`,
  rosterHourLabel: '时段', rosterHourAll: '全部时段', hourBoothsTitle: (n: number) => `企业摊位 · ${n}`, hourBoothsNone: '这个时段没有符合条件的企业摊位。',
  hourStatus: (day: string, hour: string, people: number, booths: number) =>
    `${day ? `12/${day}` : '12/29–31'} · ${hour}:00–${Number(hour) + 1}:00 JST · ${people} 位 Coser、${booths} 个企业摊位。只匹配公布了起止时间的记录,不把开馆时间当出演时间。`,
  popularityNote: 'X 热度按同一人粉丝最多的已绑定账号排行;约数来自公开快照,「暂缺」表示尚未核实,并非零粉丝。',
  nationalityNote: '国籍只列有公开依据的;「未核实」不代表日本人,只是还没有依据。', closePicker: '关闭',
  xChip: (value: string, approx: boolean) => `X ${approx ? '约 ' : ''}${value}`, xChipMissing: 'X 暂缺',
  xFollowers: (value: string, approx: boolean) => `${approx ? '约 ' : ''}${value} 粉丝`, xFollowersMissing: '粉丝数暂缺',
  nationality: '国籍', nationalityUnknown: '国籍未核实', nationalitySource: '国籍依据', followersTitle: 'X 粉丝数',
  // 出场顺序、品书
  orderAt: (group: string, rank: number) => `${group} · 第 ${rank} 位`, orderTimeTba: '时间待公布', orderQueueTitle: '按出场顺序 · 具体时间待公布', orderRank: (n: number) => `第 ${n} 位`,
  menuTitle: '摊位品书(お品書き)', menuNone: '暂无已公布的品书', menuOpen: '打开品书',
  // 地图类型标记与 DAY2 同人地图
  legendPlain: '一般展台', legendCos: '有 Coser', legendEvent: '有活动/互动', legendBoth: '两者都有', legendGift: '无料(部分需完成条件)',
  circleTab: '同人', circleTitle: 'DAY2 · 12/30 同人摊位地图',
  circleNote: '底图来自主办方官方 PDF。标记只代表本站已核实的 DAY2 摊位或关联记录,不是全展名单;只确认区块时不标具体桌号。',
  circleSearch: '摊号或 Coser,如 ね42', circleShown: (n: number) => `显示 ${n} 条已核实记录(非全展名单)`, circleNone: '这个馆或搜索词暂无已标注的记录,仍可查看官方底图。',
  circleExact: '已定位桌号', circleAreaOnly: '地图仅标区块', circleClear: '清除', circleResetZoom: '复位', circleZoomRead: (n: number) => `${n}%`,
  circleMapAlt: (hall: string) => `${hall}官方 PDF 底图`, circleOffline: '底图要联网加载一次,之后可离线查看。', circleOfficialPdf: '官方 PDF', circleLoading: '底图加载中…',
  circleSource: '公开来源',
  circleListTitle: (n: number) => `同人名单 · ${n} 人`, circleDrawerHandle: '拖动调整名单高度', circleDrawerDetent: ['已收起', '半开', '全开'], circleRetry: '重新加载底图', circleBlockOnly: '仅区块,未定位到桌号', circleFocused: (n: number) => `已定位 ${n} 人`, circleTapHint: '点名单里的人,地图会放大定位',
  // 点展位看 Coser 资料
  previewOf: (name: string) => `查看${name}的资料`, previewClose: '收起资料', previewFull: '完整资料 ›', previewNoAppear: '这一天没有出展记录',
};

export type Strings = typeof zh;

const en: Strings = {
  sep: ', ',
  tabBooths: 'Booths', tabMap: 'Map', tabFavorites: 'Saved', tabInfo: 'Info',
  viewBooths: 'Booth', viewCast: 'Cast', viewRoster: 'List',
  offlinePrefix: 'Offline · ', updated: (time) => `Updated ${time}`,
  allDays: 'All', overview: '3 days',
  weekday: { '29': 'Tue', '30': 'Wed', '31': 'Thu' },
  dayTitle: { '29': '12/29 · Day 1', '30': '12/30 · Day 2', '31': '12/31 · Day 3' },
  dateTba: 'Date TBA', timeTba: 'Time TBA', dateTimeTba: 'Date / time TBA',
  allHalls: 'All halls', westHalls: 'West', southHalls: 'South', otherHalls: 'Photo areas / Doujin',
  allTypes: 'All types', all: 'All', cosAppearance: 'Cosplayers', free: 'Freebies', groupPhoto: 'Photo op', instantPhoto: 'Instant photo', liveEvent: 'Live event', purchaseBonus: 'Purchase bonus', event: 'Event', bonus: 'Bonus',
  byHall: 'By hall', boothAz: 'Booths A–Z', boothKana: 'Booths Kana', coserAz: 'Coser A–Z', coserKana: 'Coser Kana',
  kanaNote: 'Names without a reliable Japanese reading are listed last.',
  searchAll: 'Booth, coser, character…', searchRoster: 'Name, romaji or handle', clearSearch: 'Clear search',
  suggestions: 'Suggestions', noSuggestions: 'No suggestions. Try a short name, romaji or booth number.', closeSuggestions: 'Close suggestions',
  kindBooth: 'Booth', kindArea: 'Area', kindCoser: 'Coser', kindRole: 'Role', unconfirmed: 'Attendance unconfirmed',
  sectionRoster: 'Cosplayers', sectionCast: 'Lineup', sectionCorp: (mode) => `Company booths · ${mode === 'az' ? 'A–Z' : 'Kana'}`, sectionOther: 'Photo areas & others',
  emptyRoster: 'No matching cosplayers', emptyList: 'Nothing matches\nTry another date or type',
  roleTba: 'Character TBA', cosers: (n) => `COS ×${n}`, cosTba: 'COS TBA', eventBonus: 'Event/Bonus',
  records: (n) => count(n, 'public record'), unverified: 'C109 unconfirmed',
  openInMaps: (name) => `Open ${name} in Google Maps`, catTap: 'Pet the cat', catLuck: 'Tap a few more times for good luck', gameTitle: 'Cat Dash', gameStart: 'Tap to jump over obstacles', gameJump: 'Jump', gamePaused: 'Paused. Tap to resume', gameOver: 'Bonk!', gameScore: (n) => `Score ${n}`, gameBest: (n) => `Best ${n}`, gameAgain: 'Play again', gameExit: 'Exit', favorite: (name) => `Save ${name}`, unfavorite: (name) => `Remove ${name}`,
  profileOf: (name) => `${name} profile`,
  favoritesTitle: '♥ Saved', favoritesEmpty: 'Nothing saved yet\nTap the heart on a booth or coser\nSaved booths build a daily schedule',
  agendaTitle: (day) => `12/${day} announced times (JST)`, boothsSection: 'Booths', coserSection: 'Cosplayers', goneCoser: (name) => `${name} (not in current data)`,
  photoAreas: 'Photo areas', legendFree: 'Freebie/Event', marked: (n) => `${n} marked`,
  stillSearching: (query) => `List search “${query}” is active`, stillRegion: 'List hall filter is active', tapToClear: 'Tap to clear',
  mapHint: 'Tap a booth · Not to scale · ', officialPdf: 'Official PDF ›',
  floorMap: (floor) => `${floor} booth map`, zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit',
  half: 'Half height', expand: 'Expand', close: 'Close', hasFree: 'Freebies', canPhoto: 'Photo op', seeBelow: 'Details via the button below',
  noCos: 'No cosplayers announced yet.', noListDay: (day) => `No confirmed lineup for 12/${day} yet.`, boothDetail: 'Booth details',
  listTba: 'Lineup TBA', confirmed: 'Confirmed', cancelled: 'Cancelled',
  back: 'Back', boothTitle: 'Booth', boothGone: 'This booth is no longer in the data', showOnMap: 'Show on map', officialList: 'Official listing',
  noArrangement: 'Nothing announced for this date',
  emptyCos: 'No cosplayers announced\nfor this date', emptyFree: 'No verified freebies for this date\nSee “Event” for purchase bonuses',
  emptyEvent: 'No verified events or\npurchase bonuses for this date', emptyPhoto: 'No verified visitor photo ops\nA coser appearing does not mean photos are allowed',
  roleLine: (role) => `Character · ${role}`, tba: 'TBA',
  officialPhoto: 'Official / self-published photo', officialRoleImage: 'Official character art',
  linkSource: 'Announcement', linkProfile: 'Profile', linkReference: 'Reference',
  coserTitle: 'Coser', coserGone: 'This coser is no longer in the data', hasRecord: 'C109 appearance announced', noRecord: 'C109 not yet confirmed',
  appearances: '▶ C109 appearances · JST', noAnnouncement: 'No announcement found for C109 yet', noneThisDay: 'No confirmed appearance on this date.',
  undatedNote: 'Undated appearances are under “All · 3 days”.', accounts: 'Official accounts', accountSources: 'Verification sources',
  sourceOf: (label) => `${label} source`, fromHomepage: 'From the coser’s verified public page.', noAccounts: 'No verified public account yet.',
  kindCircle: 'Doujin circle', kindCorp: 'Company booth', kindPublic: 'Photo area', kindPending: 'Unconfirmed',
  circleSpot: (booth) => (booth ? `Space ${booth}` : 'Space TBA'), announcement: 'Announcement', roleSource: 'Event / character source',
  showRoleImage: 'Character reference', searchRoleImage: 'Character reference image',
  notCached: 'Image not cached\nTap to open original', tapToClose: (caption) => `${caption} · Tap to close`,
  areaMap: (name) => `${name} map`, parkNote: 'No light stands, tripods or reflectors; no changing rooms. This sketch is approximate; follow the organiser’s map.',
  areaNote: 'Light stands, tripods and reflectors may be restricted when crowded. Hours may change.', jstNote: 'Times are JST. Area opening hours are not coser appearance times.',
  parkOriginal: 'Organiser’s map', parkRules: 'Park event rules', comiketOriginal: 'Comiket original', photoGuide: 'Hours & photo guide',
  publicTimes: 'Announced coser times', noPublicTimes: 'No announcement with a specific location yet.', areaOffline: 'Area map not cached yet. Open it once online, or pre-download from Info.',
  parkCaption: 'Disaster Prevention Park · sketch',
  parkLabels: ['Ariake gate', 'Ariake Hosp.', 'COS plaza', 'South lawn', 'South gate', 'SE gate', 'To Tokyo Big Sight'],
  infoTitle: 'Info', language: 'Language',
  eventDates: 'Dec 29–31, 2026 ·', venue: 'Tokyo Big Sight', eventHours: 'Company area 10:30–17:00, to 16:00 on the 31st\n(JST)',
  dataTitle: 'Data & offline', dataSummary: (time, n) => `Data updated ${time} JST · ${count(n, 'entry', 'entries')}`, using: (origin) => `Using: ${origin}`,
  origin: { bundled: 'snapshot shipped with app', cache: 'local cache', network: 'fresh from network' },
  offlineNote: 'No network. Saved data is still available.', syncedNote: 'In sync. Checks every 90 s while open.',
  checking: 'Checking…', checkData: 'Check for updates', downloading: (i, n) => `Downloading ${i}/${n}…`, cached: (ok, n) => `Cached ${ok}/${n} images`,
  prefetch: (n) => `Download all images (${n})`, prefetchHint: 'Venue network is poor. Download on Wi-Fi before you go.',
  luckyFollow: 'Tap follow for good luck!', aboutAuthors: 'About the authors', aboutAuthor: (name) => `About ${name}`, official: 'Official resources', officialMap: 'Official booth map',
  disclaimer: 'Unofficial app, not affiliated with the Comic Market Preparations Committee or exhibitors. Compiled from public announcements; may be wrong or outdated. Official notices and on-site guidance take priority. Images belong to their owners.\nFont: Fusion Pixel Font (SIL OFL 1.1).',
  privacyTitle: 'Data & privacy', privacy: 'If you agree, the app sends anonymous crash reports and usage statistics (kinds of screens opened, time spent, device model, OS version, language, approximate region, a random identifier) to Google Firebase to help improve it. No advertising ID, search text or saved items are collected.',
  consentTitle: 'Help improve the app?', consentHint: 'Nothing is collected by default. Everything works if you decline, and you can change this later under Info.', consentAllow: 'Allow', consentDeny: 'Don’t allow',
  shareData: 'Send crash reports and usage statistics', switchOn: 'On', switchOff: 'Off', privacyPolicy: 'Privacy policy', contact: 'Contact', reportIssue: 'GitHub Issues',
  updatingPercent: (p) => `Downloading ${p}%`, installApk: 'Install', updateTo: (v, mb) => `Update to ${v} (${mb} MB)`,
  updateFailed: 'Download or install failed. Retry, or use your browser.', openDownloads: 'Open downloads', version: (v) => `Version ${v}`,
  newVersion: (v) => `Version ${v} is available. If asked about unknown sources, allow it once. Saved items are kept.`,
  checkVersion: 'Check for new version', upToDate: 'You’re up to date.', checkFailed: 'Check failed. Try again later.',
  sortPopularity: 'X followers', rosterAllKinds: 'All', rosterCorp: 'Corporate', rosterCircle: 'Doujin', rosterKindLabel: 'Type', rosterDayLabel: 'Day',
  rosterBoothLabel: 'Booth', rosterBoothAll: 'All doujin booths', rosterBoothPick: 'Pick a doujin booth', rosterCountryLabel: 'Country', rosterCountryAll: 'All', unknownCountry: 'Unverified',
  country: (name) => ({ 中国: 'China', 日本: 'Japan', 韩国: 'Korea', 马来西亚: 'Malaysia' } as Record<string, string>)[name] ?? name, rosterCount: (n) => count(n, 'person', 'people'), popularityRank: (n) => `Rank #${n}`,
  rosterHourLabel: 'Time', rosterHourAll: 'Any time', hourBoothsTitle: (n) => `Company booths · ${n}`, hourBoothsNone: 'No company booths in this time slot.',
  hourStatus: (day, hour, people, booths) =>
    `${day ? `12/${day}` : '12/29–31'} · ${hour}:00–${Number(hour) + 1}:00 JST · ${people} cosplayer${people === 1 ? '' : 's'}, ${booths} company booth${booths === 1 ? '' : 's'}. Only entries with a published start and end time match; opening hours are not treated as appearance times.`,
  popularityNote: 'Ranked by the most-followed linked X account of each person. "~" marks rounded public figures; "n/a" means not checked yet, not zero followers.',
  nationalityNote: 'Countries are listed only with a public source. "Unverified" does not mean Japanese, just that no source is known.', closePicker: 'Close',
  xChip: (value, approx) => `X ${approx ? '~' : ''}${value}`, xChipMissing: 'X n/a',
  xFollowers: (value, approx) => `${approx ? '~' : ''}${value} followers`, xFollowersMissing: 'Followers n/a',
  nationality: 'Country', nationalityUnknown: 'Country unverified', nationalitySource: 'Source for country', followersTitle: 'X followers',
  orderAt: (group, rank) => `${group} · No. ${rank}`, orderTimeTba: 'Time TBA', orderQueueTitle: 'By appearance order · times TBA', orderRank: (n) => `No. ${n}`,
  menuTitle: 'Circle menu (oshinagaki)', menuNone: 'No menu published yet', menuOpen: 'Open menu',
  legendPlain: 'Other booth', legendCos: 'Cosplayers', legendEvent: 'Event / activity', legendBoth: 'Both', legendGift: 'Freebies (some need a task)',
  circleTab: 'Doujin', circleTitle: 'DAY2 · 12/30 Doujin map',
  circleNote: 'Base maps come from the official PDF. Markers show only verified DAY2 stalls or related records, not every circle. If only the block is confirmed, no table is marked.',
  circleSearch: 'Table no. or cosplayer, e.g. ね42', circleShown: (n) => `${count(n, 'verified record')} (not every circle)`, circleNone: 'No marked records for this hall or search. The official base map is still shown.',
  circleExact: 'Table located', circleAreaOnly: 'Block only', circleClear: 'Clear', circleResetZoom: 'Reset', circleZoomRead: (n) => `${n}%`,
  circleMapAlt: (hall) => `${hall} official PDF base map`, circleOffline: 'The base map loads once online, then works offline.', circleOfficialPdf: 'Official PDF', circleLoading: 'Loading map…',
  circleSource: 'Source',
  circleListTitle: (n) => `Circle list · ${n}`, circleDrawerHandle: 'Drag to resize the list', circleDrawerDetent: ['Collapsed', 'Half open', 'Fully open'], circleRetry: 'Reload base map', circleBlockOnly: 'Block only, table unknown', circleFocused: (n) => `${n} located`, circleTapHint: 'Tap a name to zoom the map to it',
  previewOf: (name) => `Show profile of ${name}`, previewClose: 'Hide profile', previewFull: 'Full profile ›', previewNoAppear: 'No appearance on this day',
};

const ja: Strings = {
  sep: '、',
  tabBooths: 'ブース', tabMap: 'マップ', tabFavorites: 'お気に入り', tabInfo: '情報',
  viewBooths: 'ブース', viewCast: '出演', viewRoster: '名簿',
  offlinePrefix: 'オフライン ', updated: (time) => `更新 ${time}`,
  allDays: '3日間', overview: 'まとめ',
  weekday: { '29': '火', '30': '水', '31': '木' },
  dayTitle: { '29': '12/29 · 1日目', '30': '12/30 · 2日目', '31': '12/31 · 3日目' },
  dateTba: '日程未発表', timeTba: '時間未発表', dateTimeTba: '日程・時間未発表',
  allHalls: '全ホール', westHalls: '西', southHalls: '南', otherHalls: '撮影エリア/同人',
  allTypes: '全種類', all: 'すべて', cosAppearance: 'コスプレ', free: '無料配布', groupPhoto: '撮影会', instantPhoto: 'チェキ', liveEvent: 'ステージ等', purchaseBonus: '購入特典', event: '企画', bonus: '特典',
  byHall: 'ホール順', boothAz: '企業 A–Z', boothKana: '企業 50音', coserAz: 'レイヤー A–Z', coserKana: 'レイヤー 50音',
  kanaNote: '読みが確認できない名前は末尾に並びます。',
  searchAll: 'ブース・レイヤー・キャラ', searchRoster: '名前・ローマ字・ID', clearSearch: '検索をクリア',
  suggestions: '候補', noSuggestions: '候補がありません。略称・ローマ字・ブース番号でお試しください', closeSuggestions: '候補を閉じる',
  kindBooth: 'ブース', kindArea: 'エリア', kindCoser: 'レイヤー', kindRole: 'キャラ', unconfirmed: '出展未確認',
  sectionRoster: 'コスプレイヤー名簿', sectionCast: '出演者', sectionCorp: (mode) => `企業ブース · ${mode === 'az' ? 'A–Z' : '50音'}`, sectionOther: '撮影エリアほか',
  emptyRoster: '該当するレイヤーがいません', emptyList: '該当する結果がありません\n日付や種類を変えてみてください',
  roleTba: 'キャラ未発表', cosers: (n) => `COS ${n}人`, cosTba: 'COS未発表', eventBonus: '企画/特典',
  records: (n) => `公開情報 ${n}件`, unverified: 'C109 未確認',
  openInMaps: (name) => `${name}をGoogleマップで開く`, catTap: 'ネコをなでる', catLuck: '何回かタップすると、いいことがあるかも', gameTitle: 'ネコダッシュ', gameStart: 'タップでジャンプ。障害物をよけよう', gameJump: 'ジャンプ', gamePaused: '一時停止中。タップで再開', gameOver: 'ぶつかった!', gameScore: (n) => `スコア ${n}`, gameBest: (n) => `ハイスコア ${n}`, gameAgain: 'もう一回', gameExit: 'やめる', favorite: (name) => `${name}をお気に入りに追加`, unfavorite: (name) => `${name}をお気に入りから外す`,
  profileOf: (name) => `${name}のプロフィール`,
  favoritesTitle: '♥ お気に入り', favoritesEmpty: 'まだ登録がありません\nブースやレイヤーのハートを押すと\n当日のスケジュールが表示されます',
  agendaTitle: (day) => `12/${day} 発表済みの時間(日本時間)`, boothsSection: 'ブース', coserSection: 'レイヤー', goneCoser: (name) => `${name}(現在の情報にありません)`,
  photoAreas: '撮影エリア', legendFree: '無料/企画', marked: (n) => `${n}件表示`,
  stillSearching: (query) => `一覧の検索「${query}」が有効`, stillRegion: '一覧のホール絞り込みが有効', tapToClear: 'タップで解除',
  mapHint: 'ブースをタップ · 略図 · ', officialPdf: '公式配置図PDF ›',
  floorMap: (floor) => `${floor}ブース図`, zoomIn: '拡大', zoomOut: '縮小', fit: '全体表示',
  half: '半分表示', expand: '広げる', close: '閉じる', hasFree: '無料配布あり', canPhoto: '撮影可', seeBelow: '詳しくは下のボタンへ',
  noCos: 'コスプレ出演は未発表です。', noListDay: (day) => `12/${day} の確定した出演者はまだいません。`, boothDetail: 'ブース詳細を見る',
  listTba: '出演者未発表', confirmed: '確定', cancelled: '中止',
  back: '戻る', boothTitle: 'ブース詳細', boothGone: 'このブースは最新情報にありません', showOnMap: 'マップで見る', officialList: '公式一覧',
  noArrangement: 'この日の発表はありません',
  emptyCos: 'この日のコスプレ出演は\nまだ発表されていません', emptyFree: 'この日の確認済み無料配布はありません\n購入特典は「企画」へ',
  emptyEvent: 'この日の確認済みの企画・\n購入特典はありません', emptyPhoto: 'この日の確認済みの撮影会はありません\n出演があっても撮影できるとは限りません',
  roleLine: (role) => `キャラ · ${role}`, tba: '未発表',
  officialPhoto: '公式・本人公開の写真', officialRoleImage: 'キャラ公式画像',
  linkSource: '告知元', linkProfile: 'プロフィール', linkReference: '参考',
  coserTitle: 'レイヤー情報', coserGone: 'このレイヤーは最新情報にありません', hasRecord: 'C109 出展の公開情報あり', noRecord: 'C109 出展未確認',
  appearances: '▶ C109 出展情報 · 日本時間', noAnnouncement: '今回の出展告知はまだ見つかりません', noneThisDay: 'この日の確定した出展はありません。',
  undatedNote: '日程未発表の予定は「3日間まとめ」で確認できます。', accounts: '本人の公開アカウント', accountSources: '確認元',
  sourceOf: (label) => `${label} 確認元`, fromHomepage: '確認済みの本人公開ページより。', noAccounts: '確認済みの公開アカウントはありません。',
  kindCircle: '同人サークル', kindCorp: '企業ブース出演', kindPublic: '撮影エリア', kindPending: '未確認',
  circleSpot: (booth) => (booth ? `スペース ${booth}` : 'スペース未発表'), announcement: '出展告知', roleSource: '企画・キャラの出典',
  showRoleImage: 'キャラ参考画像を見る', searchRoleImage: 'キャラ参考画像',
  notCached: '画像が未保存です\nタップで元画像を開く', tapToClose: (caption) => `${caption} · タップで閉じる`,
  areaMap: (name) => `${name}の地図`, parkNote: 'ライトスタンド・三脚・レフ板の使用は禁止。更衣室はありません。略図のため、範囲は主催者の地図をご確認ください。',
  areaNote: '混雑時はライトスタンド・三脚・レフ板が制限される場合があります。時間は天候や混雑で変わることがあります。', jstNote: '時刻は日本時間です。エリアの開放時間はレイヤーの出演時間ではありません。',
  parkOriginal: '主催者の地図', parkRules: '防災公園のイベントと注意事項', comiketOriginal: 'コミケ公式の元図', photoGuide: '開放時間と撮影案内',
  publicTimes: '発表済みの出演時間', noPublicTimes: '場所を明記した告知はまだありません。', areaOffline: '公式エリア図が未保存です。オンラインで一度開くか、「情報」で事前ダウンロードしてください。',
  parkCaption: '防災公園 · 位置の略図',
  parkLabels: ['有明口', '有明病院', 'COS広場', '南側の芝生', '南口', '南東口', '東京ビッグサイト方面'],
  infoTitle: '情報', language: '言語',
  eventDates: '2026/12/29~31', venue: '東京ビッグサイト', eventHours: '企業ブース 10:30~17:00、31日は16:00まで\n(日本時間)',
  dataTitle: 'データとオフライン', dataSummary: (time, n) => `情報更新 ${time} JST · ${n}件`, using: (origin) => `使用中:${origin}`,
  origin: { bundled: 'アプリ内蔵データ', cache: '端末の保存データ', network: '取得したばかりのデータ' },
  offlineNote: 'ネットに接続できません。保存済みの情報は見られます', syncedNote: '同期済み。起動中は90秒ごとに確認します',
  checking: '確認中…', checkData: '今すぐ更新を確認', downloading: (i, n) => `ダウンロード中 ${i}/${n}…`, cached: (ok, n) => `${ok}/${n}枚を保存しました`,
  prefetch: (n) => `画像をすべて保存(${n}枚)`, prefetchHint: '会場は電波が弱いので、出発前にWi-Fiで保存してください。',
  luckyFollow: 'フォローすると幸運が訪れるよ！', aboutAuthors: '作者について', aboutAuthor: (name) => `${name}について`, official: '公式資料', officialMap: '公式ブース配置図',
  disclaimer: '非公式アプリです。コミックマーケット準備会および出展者とは関係ありません。公開告知をもとにしており、誤りや古い情報を含むことがあります。公式発表と現地の案内を優先してください。画像の権利は各権利者に帰属します。\nフォント:Fusion Pixel Font(SIL OFL 1.1)。',
  privacyTitle: 'データとプライバシー', privacy: '同意いただいた場合、匿名のクラッシュレポートと利用状況(開いた画面の種類、利用時間、機種、OSのバージョン、言語、おおよその地域、ランダムな識別子)を Google Firebase に送信し、アプリの改善に使います。広告ID、検索内容、お気に入りの内容は収集しません。',
  consentTitle: '改善にご協力いただけますか?', consentHint: '初期状態では何も収集しません。同意しなくてもすべての機能が使えます。あとから「情報」で変更できます。', consentAllow: '同意する', consentDeny: '同意しない',
  shareData: 'クラッシュレポートと利用状況を送信', switchOn: 'オン', switchOff: 'オフ', privacyPolicy: 'プライバシーポリシー', contact: 'お問い合わせ', reportIssue: 'GitHub Issues',
  updatingPercent: (p) => `ダウンロード中 ${p}%`, installApk: 'インストール', updateTo: (v, mb) => `${v} に更新(${mb}MB)`,
  updateFailed: 'ダウンロードかインストールに失敗しました。再試行するかブラウザで入手してください', openDownloads: 'ダウンロードページ', version: (v) => `バージョン ${v}`,
  newVersion: (v) => `新しいバージョン ${v} があります。提供元不明の確認が出たら一度許可してください。お気に入りは残ります。`,
  checkVersion: '新バージョンを確認', upToDate: '最新版です。', checkFailed: '確認できませんでした。後でお試しください',
  sortPopularity: 'Xフォロワー数', rosterAllKinds: 'すべて', rosterCorp: '企業', rosterCircle: '同人', rosterKindLabel: '種類', rosterDayLabel: '出展日',
  rosterBoothLabel: 'スペース', rosterBoothAll: 'すべての同人スペース', rosterBoothPick: '同人スペースを選ぶ', rosterCountryLabel: '国籍', rosterCountryAll: 'すべて', unknownCountry: '未確認',
  country: (name) => ({ 中国: '中国', 日本: '日本', 韩国: '韓国', 马来西亚: 'マレーシア' } as Record<string, string>)[name] ?? name, rosterCount: (n) => `${n}人`, popularityRank: (n) => `人気 #${n}`,
  rosterHourLabel: '時間帯', rosterHourAll: 'すべての時間帯', hourBoothsTitle: (n) => `企業ブース · ${n}`, hourBoothsNone: 'この時間帯に該当する企業ブースはありません。',
  hourStatus: (day, hour, people, booths) =>
    `${day ? `12/${day}` : '12/29–31'} · ${hour}:00–${Number(hour) + 1}:00 JST · レイヤー${people}人、企業ブース${booths}件。開始・終了時刻が公開されている記録だけを対象にし、開場時間は出演時間として扱いません。`,
  popularityNote: '同じ人がリンクしているXアカウントのうち最多のフォロワー数で並べます。「約」は公開時点の概数、「未取得」は未確認で、0人という意味ではありません。',
  nationalityNote: '国籍は公開された根拠があるものだけ表示します。「未確認」は日本人という意味ではなく、根拠が見つかっていないだけです。', closePicker: '閉じる',
  xChip: (value, approx) => `X ${approx ? '約' : ''}${value}`, xChipMissing: 'X 未取得',
  xFollowers: (value, approx) => `${approx ? '約' : ''}${value} フォロワー`, xFollowersMissing: 'フォロワー数 未取得',
  nationality: '国籍', nationalityUnknown: '国籍 未確認', nationalitySource: '国籍の根拠', followersTitle: 'Xフォロワー数',
  orderAt: (group, rank) => `${group} · ${rank}番目`, orderTimeTba: '時間未発表', orderQueueTitle: '出演順 · 時間は未発表', orderRank: (n) => `${n}番目`,
  menuTitle: 'お品書き', menuNone: '公開されたお品書きはありません', menuOpen: 'お品書きを開く',
  legendPlain: '一般ブース', legendCos: 'コスプレあり', legendEvent: '企画・体験あり', legendBoth: '両方あり', legendGift: '無料配布(条件付きあり)',
  circleTab: '同人', circleTitle: 'DAY2 · 12/30 同人スペース図',
  circleNote: '下地は主催者の公式PDFです。印は確認済みの DAY2 スペースと関連情報だけで、全サークルではありません。ブロックのみ確認できた場合は卓を示しません。',
  circleSearch: 'スペース番号かレイヤー(例:ね42)', circleShown: (n) => `確認済み ${n}件(全サークルではありません)`, circleNone: 'このホール・検索語に印のある情報はありません。公式の下地は見られます。',
  circleExact: '卓の位置あり', circleAreaOnly: 'ブロックのみ', circleClear: 'クリア', circleResetZoom: 'リセット', circleZoomRead: (n) => `${n}%`,
  circleMapAlt: (hall) => `${hall} 公式PDFの下地`, circleOffline: '下地は一度オンラインで読み込むと、オフラインでも見られます。', circleOfficialPdf: '公式PDF', circleLoading: '読み込み中…',
  circleSource: '出典',
  circleListTitle: (n) => `サークル一覧 · ${n}件`, circleDrawerHandle: 'ドラッグで一覧の高さを調整', circleDrawerDetent: ['閉じた状態', '半分', '全開'], circleRetry: '地図を再読み込み', circleBlockOnly: 'ブロックのみ(卓は不明)', circleFocused: (n) => `${n}件を表示中`, circleTapHint: '名前をタップすると地図が拡大します',
  previewOf: (name) => `${name}のプロフィールを開く`, previewClose: 'プロフィールを閉じる', previewFull: '詳しいプロフィール ›', previewNoAppear: 'この日の出展はありません',
};

export const STRINGS: Record<Lang, Strings> = { zh, en, ja };

// 数据里写死的固定标签(馆名、特典类型、占位名单、链接名)。表里没有的原样返回。
const FIXED: Record<string, [en: string, ja: string]> = {
  '西 3 馆': ['West 3', '西3ホール'], '西 4 馆': ['West 4', '西4ホール'], '西 3／4 馆区': ['West 3–4', '西3・4ホール'], '西 3／4 馆': ['West 3–4', '西3・4'],
  '南 3 馆': ['South 3', '南3ホール'], '南 4 馆': ['South 4', '南4ホール'], '南 3／4 馆区': ['South 3–4', '南3・4ホール'], '南 3／4 馆': ['South 3–4', '南3・4'],
  '南 4': ['S4', '南4'], '南 3': ['S3', '南3'],
  '东8馆摄影区': ['East 8 photo area', '東8ホール撮影エリア'], '东7馆外摄影区': ['Outside East 7 area', '東7外撮影エリア'],
  '屋顶展示场': ['Rooftop', '屋上展示場'], '庭园': ['Garden', '庭園'], '场外 · 防灾公园': ['Off-site · Park', '場外 · 防災公園'], '待核实': ['Unconfirmed', '未確認'], '同人出展': ['Doujin circles', '同人サークル'],
  '西1・2': ['West 1–2', '西1・2'], '南1・2': ['South 1–2', '南1・2'], '东1・2・3': ['East 1–3', '東1・2・3'], '东7': ['East 7', '東7'],
  '会场总览': ['Overview', '全体図'], '东8馆（内＋外）': ['East 8 (in & out)', '東8(内+外)'], '东7馆外': ['Outside East 7', '東7外'], '天台': ['Rooftop', '屋上'], '防灾公园（场外）': ['Park (off-site)', '防災公園(場外)'], '不开放': ['Closed', '開放なし'],
  '无料': ['Freebie', '無料配布'], '条件无料': ['Conditional freebie', '条件付き無料'], '合照': ['Photo op', '撮影会'], '拍立得': ['Instant photo', 'チェキ'], '购买特典': ['Purchase bonus', '購入特典'], '活动': ['Event', '企画'],
  '官方名录展台': ['Listed company booth', '公式一覧の企業ブース'], '官方 COS 出演（名单待公布）': ['Official cosplayers (TBA)', '公式コスプレ出演(未発表)'], '官方拍摄区': ['Official photo area', '公式撮影エリア'], '独立主办公共拍摄区': ['Independent public photo area', '独立主催の撮影エリア'],
  'C109 官方公告': ['C109 official notices', 'C109 公式のお知らせ'], '官方会场图 PDF': ['Venue map PDF', '公式会場図 PDF'], '西馆／南馆楼层图': ['West / South floor plans', '西・南フロア図'], '企业展台手册': ['Company booth guide', '企業ブースパンフ'], 'Web Catalog 企业目录': ['Web Catalog companies', 'Webカタログ企業一覧'], '官方 COS 摄影公告': ['Official cosplay notices', '公式コスプレ案内'],
  '小红书': ['RedNote', 'RED'], 'B 站': ['Bilibili', 'bilibili'], 'B站': ['Bilibili', 'bilibili'], '抖音': ['Douyin', 'Douyin'], '微博': ['Weibo', 'Weibo'],
};

export const fixedLabel = (lang: Lang, text: string) => (lang !== 'zh' && Object.hasOwn(FIXED, text) ? FIXED[text][lang === 'en' ? 0 : 1] : text);

/** 中文界面用中文展台名;其他语言用主办方原名,摄影区用馆区译名 */
export function placeName(lang: Lang, p: Place): string {
  if (lang === 'zh') return p.name;
  if (p.kind === 'area') return fixedLabel(lang, areaZone[p.hall] ?? p.name);
  return p.original || p.name;
}
// 摄影区的地点名与 site.zones 一致,这里只列会出现的几个
const areaZone: Record<string, string> = { east8: '东8馆摄影区', east7: '东7馆外摄影区', roof: '屋顶展示场', garden: '庭园', park: '场外 · 防灾公园' };

/** 中文界面「中文名 / 日文名」,其他语言只写原名 */
export const roleName = (lang: Lang, e: EventRecord) => (lang === 'zh' ? roleLabel(e) : e.character);
export const roleZh = (lang: Lang, e: EventRecord) => (lang === 'zh' ? chineseRole(e) : '');

export const timingText = (lang: Lang, e: EventRecord, day: string) => timing(e, day, STRINGS[lang]);

export function makeI18n(lang: Lang) {
  return {
    lang,
    t: STRINGS[lang],
    label: (text: string) => fixedLabel(lang, text),
    placeName: (p: Place) => placeName(lang, p),
    roleName: (e: EventRecord) => roleName(lang, e),
    roleZh: (e: EventRecord) => roleZh(lang, e),
    timing: (e: EventRecord, day: string) => timingText(lang, e, day),
  };
}
export type I18n = ReturnType<typeof makeI18n>;
