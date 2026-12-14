// 多语言匹配的文字处理:假名归一、罗马字、拼写容错。移植自原网页。

/** 片假名并到平假名 */
export const kana = (s: string) =>
  String(s || '').normalize('NFKC').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));

/** 比较用的归一形式:忽略假名种类、声调符号、大小写、空格和标点 */
export const fold = (s: string) =>
  kana(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const romaji = 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa wi we o n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po vu a i u e o ya yu yo wa'.split(' ');
const kanaValues: Record<string, string> = Object.fromEntries(
  Array.from('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわゐゑをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔぁぃぅぇぉゃゅょゎ').map((c, i) => [c, romaji[i]]),
);
const digraph: Record<string, string> = { しぇ: 'she', じぇ: 'je', ちぇ: 'che', てぃ: 'ti', でぃ: 'di', ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', うぃ: 'wi', うぇ: 'we', うぉ: 'wo', とぅ: 'tu', どぅ: 'du', てゅ: 'tyu', でゅ: 'dyu', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo' };

export function romanize(s: string): string {
  const t = kana(s);
  let out = '';
  let double = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    const next = t[i + 1];
    if (c === 'っ') {
      double = true;
      continue;
    }
    if (c === 'ー') {
      out += out.match(/[aeiou]$/)?.[0] || '';
      continue;
    }
    let v = digraph[c + next];
    if (v) i++;
    else if (kanaValues[c] && /[ゃゅょ]/.test(next || '') && kanaValues[c].endsWith('i')) {
      v = kanaValues[c].slice(0, -1) + (['し', 'ち', 'じ', 'ぢ'].includes(c) ? '' : 'y') + { ゃ: 'a', ゅ: 'u', ょ: 'o' }[next as 'ゃ'];
      i++;
    } else v = kanaValues[c] || c;
    if (double && /^[a-z]/i.test(v)) out += v.startsWith('ch') ? 't' : v[0];
    double = false;
    out += v;
  }
  return out;
}

export const splitAliases = (v: string | undefined) => (v || '').split('|').filter(Boolean);

/** 一组原文 -> 可匹配的词(含假名的另加罗马字) */
export function searchTerms(...values: (string | undefined | string[])[]): string[] {
  return [...new Set(values.flat().filter((s): s is string => !!s).flatMap((s) => [fold(s), /[ぁ-ゖァ-ヶ]/.test(s) ? fold(romanize(s)) : '']).filter(Boolean))];
}

function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let n = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++n > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return n + (i < a.length ? 1 : 0) + (j < b.length ? 1 : 0) <= 1;
}

/** 匹配分:完全 100 > 前缀 > 包含 60 > 拉丁字母错一个 32 > 不匹配 0。q 要先 fold 过。 */
export function rankSearch(q: string, terms: string[]): number {
  let best = 0;
  for (const t of terms) {
    let v = t === q ? 100 : t.startsWith(q) ? 80 - q.length / 100 : t.includes(q) ? 60 : 0;
    if (!v && /^[a-z]{4,32}$/.test(q) && /^[a-z]{3,35}$/.test(t) && (oneEdit(q, t) || oneEdit(q, t.slice(0, q.length)))) v = 32;
    if (v > best) best = v;
  }
  return best;
}
