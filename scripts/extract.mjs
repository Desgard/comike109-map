// 从来源网页和 /api/events 生成内置数据。可反复运行:npm run data:update
//
// 网页内容只当数据处理:页面脚本用 acorn 解析成语法树,只取字面量,从不执行。
// 离线重跑:node scripts/extract.mjs --page page.html --events events.json
import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'acorn';

const ORIGIN = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site';
const OUT = new URL('../src/data/', import.meta.url);

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};

async function load(flag, path) {
  const file = arg(flag);
  if (file) return readFile(file, 'utf8');
  const res = await fetch(ORIGIN + path, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
  return res.text();
}

/** 把语法树里的字面量转成值;遇到任何表达式/调用直接报错。 */
function literal(node) {
  switch (node.type) {
    case 'Literal':
      return node.value;
    case 'ArrayExpression':
      return node.elements.map(literal);
    case 'ObjectExpression':
      return Object.fromEntries(
        node.properties.map((p) => {
          if (p.type !== 'Property' || p.computed || p.kind !== 'init') throw new Error('非字面量属性');
          return [p.key.type === 'Identifier' ? p.key.name : String(p.key.value), literal(p.value)];
        }),
      );
    case 'UnaryExpression':
      if (node.operator === '-') return -literal(node.argument);
      break;
    case 'CallExpression':
      // 只认 Object.freeze(字面量),其余调用一律拒绝
      if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'Object' && node.callee.property.name === 'freeze' && node.arguments.length === 1) {
        return literal(node.arguments[0]);
      }
  }
  throw new Error(`页面数据里出现了非字面量节点: ${node.type}`);
}

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((v) => walk(v, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

async function extractSite(html) {
  const wanted = ['zones', 'officialPositions', 'declared', 'icons', 'sources', 'watch', 'cnNames', 'jpNames', 'floorDefs', 'localizedRoles', 'yostarPhoto', 'yostarCrops',
    // 多语言搜索、排序读音和 Coser 资料
    'boothSearch', 'peopleSearch', 'roleSearch', 'checkedSocials', 'personAliases',
    // X 粉丝数、国籍标注、韩文艺名、DAY2 同人摊位地图
    'xFollowers', 'koreanPublicNames', 'profileNationalities', 'nationalityByProfile',
    'circleMaps', 'circleWest', 'circleSouth', 'circleExact', 'circleNames',
    // 已核实的公开头像和跨平台账号
    'recentPublicAvatars', 'crossPlatformPortraits', 'crossPlatformAccounts'];
  const found = {};
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    let ast;
    try {
      ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
    } catch {
      continue;
    }
    walk(ast, (node) => {
      if (node.type === 'VariableDeclarator' && wanted.includes(node.id.name) && node.init) {
        found[node.id.name] = literal(node.init);
      }
      // 摄影区地图的区域定义和官方链接写在 initAreas 里
      if (node.type === 'VariableDeclarator' && node.id.name === 'initAreas') {
        walk(node.init, (n) => {
          if (n.type !== 'VariableDeclarator') return;
          if (n.id.name === 'defs') found.areas = literal(n.init);
          if (['guide', 'pdf', 'park'].includes(n.id.name) && n.init?.type === 'Literal') {
            found.areaLinks = { ...found.areaLinks, [n.id.name]: n.init.value };
          }
        });
      }
      // 旧展台键 -> 新键的别名表写在 placeKey() 里
      if (node.type === 'FunctionDeclaration' && node.id.name === 'placeKey') {
        walk(node, (n) => {
          if (n.type === 'ObjectExpression') found.aliases = literal(n);
        });
      }
    });
  }
  // 首页的站主社交账号写在 HTML 里
  const social = /<nav class="site-social"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
  const ownerLinks = [...social.matchAll(/<a href="(https:\/\/[^"]+)"[^>]*>([^<]+)<\/a>/g)].map(([, url, label]) => [label, url]);
  if (ownerLinks.length) found.ownerLinks = ownerLinks;
  // 新版页面把站主账号挪进了「关于作者」页,旧的导航条没了:沿用已有的值,不让它变空
  else found.ownerLinks = JSON.parse(await readFile(new URL('site.json', OUT), 'utf8')).ownerLinks;
  // 同人底图地址可能是站内相对路径
  for (const row of Object.values(found.circleMaps ?? {})) row[0] = new URL(row[0], ORIGIN).href;
  const missing = [...wanted, 'aliases', 'areas', 'areaLinks', 'ownerLinks'].filter((k) => !(k in found));
  if (missing.length) throw new Error(`页面结构变了,找不到: ${missing.join(', ')}`);
  return found;
}

const [html, eventsText, cosersText] = await Promise.all([load('--page', '/'), load('--events', '/api/events'), load('--cosers', '/api/cosers')]);
const site = await extractSite(html);
const snapshot = JSON.parse(eventsText);
if (!Array.isArray(snapshot.events) || snapshot.events.length === 0) throw new Error('events 为空,拒绝覆盖快照');
const cosers = JSON.parse(cosersText);
if (cosers.schemaVersion !== 1 || !Array.isArray(cosers.people) || !cosers.people.length) throw new Error('名录 schemaVersion 不是 1 或为空,拒绝覆盖');
const positions = Object.keys(site.officialPositions).length;
if (positions < 50) throw new Error(`只提取到 ${positions} 个展台坐标,拒绝覆盖`);

await writeFile(new URL('site.json', OUT), JSON.stringify(site, null, 1) + '\n');
await writeFile(new URL('snapshot.json', OUT), JSON.stringify(snapshot) + '\n');
// 同人摊位关联压成 [社团编号, X 账号, 标志位, ...品书](格式见 lib/cosers.ts),不整份打包 circleBooths
const { circleBooths, ...directory } = cosers;
if (Array.isArray(circleBooths)) {
  // 人物的 circleBoothIds 压成 booths: [日期, 桌号, 馆, 社团名]
  const byId = new Map(circleBooths.map((r) => [r.id, [String(r.date).slice(-2), r.boothCode, r.hall ?? '', r.circleName ?? '']]));
  directory.people = directory.people.map(({ circleBoothIds, ...person }) => {
    const booths = (circleBoothIds ?? []).map((id) => byId.get(id)).filter(Boolean);
    return booths.length ? { ...person, booths } : person;
  });
  directory.circles = circleBooths.flatMap((r) => {
    const id = /^circle:(\d+)$/.exec(r.id ?? '')?.[1];
    return id ? [[Number(id), r.xHandle ?? '', (r.coserCandidate ? 1 : 0) | (r.accountStatus === 'contributor_reviewed' ? 2 : 0), ...(r.menuSources ?? [])]] : [];
  });
}
await writeFile(new URL('cosers.json', OUT), JSON.stringify(directory) + '\n');
console.log(`site.json: ${positions} 个坐标, ${Object.keys(site.cnNames).length} 个中文名`);
console.log(`snapshot.json: ${snapshot.events.length} 条, updated=${snapshot.updated}`);
