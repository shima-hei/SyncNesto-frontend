import type { QaCategoryRead } from "@/lib/api/generated/model";

// 並べ替え後の順に番号を振り直し、番号が変わる分類だけを返す。
// 既定値の0が並ぶ案件でも、入れ替えた順序が必ず反映される。
export function movedCategories(
  categories: QaCategoryRead[],
  index: number,
  direction: -1 | 1,
) {
  const target = index + direction;
  if (!categories[index] || !categories[target]) return [];
  const next = [...categories];
  [next[index], next[target]] = [next[target], next[index]];
  return next.flatMap((category, order) =>
    category.sort_order === order ? [] : [{ category, sort_order: order }],
  );
}

export const nextCategoryOrder = (categories: QaCategoryRead[]) =>
  Math.min(
    100000,
    Math.max(-1, ...categories.map(({ sort_order }) => sort_order)) + 1,
  );
