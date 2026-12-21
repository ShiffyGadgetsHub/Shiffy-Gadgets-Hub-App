import type { InventoryItem, SimType } from '../types';

export interface StockGroup {
  key: string;
  name: string;
  category: string;
  brand: string;
  condition: 'New' | 'Used';
  simType?: SimType;
  count: number;
  totalValue: number;
}

export function groupStock(items: InventoryItem[]): StockGroup[] {
  const map = new Map<string, StockGroup>();
  for (const item of items) {
    const key = `${item.name.toLowerCase()}__${item.condition}__${item.simType ?? ''}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.totalValue += item.sellingPrice > 0 ? item.sellingPrice : item.costPrice;
    } else {
      map.set(key, {
        key,
        name: item.name,
        category: item.category,
        brand: item.brand,
        condition: item.condition,
        simType: item.simType,
        count: 1,
        totalValue: item.sellingPrice > 0 ? item.sellingPrice : item.costPrice,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
