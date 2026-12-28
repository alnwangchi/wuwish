import { categoryOptions } from '@/constants/categories';
import type { ProductStats } from '@/types/product';

// 2026-12-28 snapshot, grouped by distinct (product ID, category), not the
// legacy storefront search. Men's traditional includes 70 cross-listed items.
export const atMigration: ProductStats = {
  total: 4485,
  multiple: 997,
  categories: {
    'popular-recommendations': 106,
    'custom-clothing': 81,
    halloween: 485,
    christmas: 95,
    'festivals-and-celebrations': 3,
    special: 149,
    disney: 776,
    marvel: 163,
    'dc-heroes': 111,
    'moviestv-series': 561,
    cartoonsanimations: 1023,
    occupation: 195,
    fashionperformance: 22,
    animals: 323,
    food: 63,
    'men-traditional-chinese': 398,
    'women-traditional-chinese': 440,
    'japanese-traditional': 176,
    'korean-traditional': 52,
    'european-traditional': 164,
    'traditional-from-various-countries': 308,
    'viking-pirates': 46,
    'doll-costume': 5,
    accessories: 1,
    'large-props': 4
  }
};

export function inventoryRows(stats: ProductStats) {
  return categoryOptions
    .map(({ label, value }) => {
      const count = stats.categories[value] ?? 0;
      const before = atMigration.categories[value] ?? 0;
      return {
        label,
        value,
        count,
        before,
        change: count - before,
        share: stats.total ? count / stats.total : 0
      };
    })
    .sort((a, b) => b.count - a.count);
}

export function percentage(share: number) {
  if (share > 0 && share < 0.001) return '<0.1%';
  return (share * 100).toFixed(1) + '%';
}
