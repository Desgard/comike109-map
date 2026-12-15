// 从来源网页生成「摊位查询」的内置数据:全馆摊位网格、企业展位尺寸、各日社团名录。
// 用法:node scripts/extract-lookup.mjs --page page.html(不带参数则抓在线页面)
//
// 页面里的脚本只用 acorn 解析成语法树取字面量,不执行;名录是页面内嵌的 JSON,当纯数据读。
// 输出的 TS 模块里各是一个字符串,运行时再 JSON.parse / 切分:
// 比起巨大的对象字面量,字符串在 Hermes 字节码里小得多,解析也只在打开查询页时发生。
import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'acorn';

const ORIGIN = 'https://c109-cos-photo-watch.mellowcastle64.chatgpt.site';
const OUT = new URL('../src/data/lookup/', import.meta.url);
const i = process.argv.indexOf('--page');
const html = i > 0 ? await readFile(process.argv[i + 1], 'utf8') : await (await fetch(ORIGIN + '/', { signal: AbortSignal.timeout(30_000) })).text();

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
  }
  throw new Error(`非字面量节点: ${node.type}`);
}
function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((v) => walk(v, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

const found = {};
for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  let ast;
  try {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  } catch {
    continue;
  }
  walk(ast, (node) => {
    // 页面里还有同名的非字面量 grid(DOM 节点),只收对象字面量
    if (node.type === 'VariableDeclarator' && ['grid', 'sizes'].includes(node.id.name) && node.init?.type === 'ObjectExpression') {
      found[node.id.name] = literal(node.init);
    }
  });
}
const raw = /<script type="application\/json" id="lk-directory">([\s\S]*?)<\/script>/.exec(html)?.[1];
if (!found.grid || !found.sizes || !raw) throw new Error('页面结构变了,找不到摊位网格、尺寸或名录');
const [genres, directory] = JSON.parse(raw);
const halls = Object.keys(found.grid);
if (halls.length < 8) throw new Error(`只找到 ${halls.length} 个馆的网格`);

// 名录:每日一个字符串。行 = 摊位号 \t 社团 \t 社团…;社团字段用 ¦ 分隔:
// 后缀(a/b/ab)、社团名、笔名(与社团名相同则空)、分类序号、コミケラボ的社团编号(24000000 起的偏移,16 进制)
const BASE = 24_000_000;
const days = {};
for (const day of ['29', '30', '31']) {
  days[day] = Object.entries(directory[day])
    .map(([code, rows]) => {
      for (const r of rows) if (r.some((v) => /[\t\n¦]/.test(String(v)))) throw new Error(`名录里有分隔符: ${code}`);
      return [code, ...rows.map(([suffix, brand, author, genre, id]) => [suffix, brand, author === brand ? '' : author, genre, (id - BASE).toString(16)].join('¦'))].join('\t');
    })
    .join('\n');
}

const banner = '// 由 scripts/extract-lookup.mjs 生成,不要手改。\n';
await writeFile(new URL('grid.ts', OUT), `${banner}// 摊位网格 {馆: [宽, 高, {区块: [编号锚点, 缺号]}]} 和企业展位尺寸,JSON 字符串。\nexport const GRID = ${JSON.stringify(JSON.stringify(found.grid))};\nexport const SIZES = ${JSON.stringify(JSON.stringify(found.sizes))};\n`);
await writeFile(
  new URL('directory.ts', OUT),
  `${banner}// 各日社团名录(来源:コミケラボ公开名录),格式见 scripts/extract-lookup.mjs。\nexport const GENRES: string[] = ${JSON.stringify(genres)};\nexport const DIRECTORY: Record<string, string> = ${JSON.stringify(days)};\n`,
);
const count = Object.values(days).reduce((n, s) => n + s.split('\n').length, 0);
console.log(`网格 ${halls.join(',')};尺寸 ${Object.keys(found.sizes).length};名录 ${count} 个摊位,${genres.length} 个分类`);
