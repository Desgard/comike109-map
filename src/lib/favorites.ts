// 收藏的 Coser:记资料页的键,另存名字,资料更新后找不到人时仍能显示和取消。纯函数。
export interface SavedCoser {
  key: string;
  name: string;
}

/** 读本机存的 JSON;坏数据和重复项丢掉 */
export function parseSavedCosers(text: string | null): SavedCoser[] {
  let input: unknown;
  try {
    input = JSON.parse(text ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(input)) return [];
  const found = new Map<string, SavedCoser>();
  for (const item of input) {
    const { key, name } = (item ?? {}) as Partial<SavedCoser>;
    if (typeof key === 'string' && key && typeof name === 'string' && name) found.set(key, { key, name });
  }
  return [...found.values()];
}

export const toggleCoser = (list: readonly SavedCoser[], { key, name }: SavedCoser): SavedCoser[] =>
  list.some((c) => c.key === key) ? list.filter((c) => c.key !== key) : [...list, { key, name }];
