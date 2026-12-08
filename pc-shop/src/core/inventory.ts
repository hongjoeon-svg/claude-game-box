// 부품 재고
import type { Catalog } from './catalog';
import type { Part } from './types';

/** 부품 id → 수량 (JSON 저장 가능한 평범한 객체) */
export type Inventory = Record<string, number>;

/** 영업 중 급하게 받는 퀵 주문: 도매가 할증 */
export const QUICK_ORDER_MARKUP = 1.25;

export function stockOf(inv: Inventory, id: string): number {
  return inv[id] ?? 0;
}

export function addStock(inv: Inventory, id: string, n: number): void {
  if (n <= 0) return;
  inv[id] = stockOf(inv, id) + n;
}

/** 재고에서 n개 빼기. 모자라면 아무것도 안 빼고 false */
export function takeStock(inv: Inventory, id: string, n: number): boolean {
  if (stockOf(inv, id) < n) return false;
  inv[id] = stockOf(inv, id) - n;
  if (inv[id] === 0) delete inv[id];
  return true;
}

export function mergeInto(target: Inventory, add: Inventory): void {
  for (const [id, n] of Object.entries(add)) addStock(target, id, n);
}

export function totalUnits(inv: Inventory): number {
  return Object.values(inv).reduce((a, b) => a + b, 0);
}

/** 재고 가치 (도매가 기준) */
export function inventoryValue(cat: Catalog, inv: Inventory): number {
  return Object.entries(inv).reduce((s, [id, n]) => s + (cat.byId.get(id)?.cost ?? 0) * n, 0);
}

/** 개업 선물: 1티어 부품 2개씩 */
export function starterInventory(cat: Catalog): Inventory {
  const inv: Inventory = {};
  for (const p of cat.parts) if (p.tier === 1 && !p.pack) inv[p.id] = 2;
  return inv;
}

/** 퀵 기사님 단골 계약 시 할증 */
export const QUICK_ORDER_MARKUP_PARTNER = 1.12;

export function quickOrderPrice(part: Part, qty = 1, markup = QUICK_ORDER_MARKUP): number {
  return Math.round((part.cost * markup) / 1000) * 1000 * qty;
}

/** "오늘 팔린 만큼 다시 채우기" 주문서 */
export function restockSoldPlan(sold: Inventory, isAvailable: (id: string) => boolean): Inventory {
  const plan: Inventory = {};
  for (const [id, n] of Object.entries(sold)) if (n > 0 && isAvailable(id)) plan[id] = n;
  return plan;
}
