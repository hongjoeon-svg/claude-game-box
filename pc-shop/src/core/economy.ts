import type { Build, Category, CustomerRequest, Part } from './types';

/** 조립비(원). 용산 관례 2~3만 원 */
export const ASSEMBLY_FEE = 30000;

/** 손님에게 새로 파는 부품 (손님이 원래 갖고 있던 부품은 제외) */
export function newParts(build: Build, req?: Pick<CustomerRequest, 'existing'>): Part[] {
  return (Object.entries(build) as [Category, Part | undefined][])
    .filter(([c, p]) => p && req?.existing?.[c]?.id !== p.id)
    .map(([, p]) => p as Part);
}

/** 손님이 '적정가'라고 느끼는 가격 = 새 부품 시장가 합 + 조립비 */
export function fairPrice(build: Build, req?: Pick<CustomerRequest, 'existing'>): number {
  return newParts(build, req).reduce((s, p) => s + p.msrp, 0) + ASSEMBLY_FEE;
}

/** 가게가 들인 원가 (도매가 합) */
export function wholesaleCost(build: Build, req?: Pick<CustomerRequest, 'existing'>): number {
  return newParts(build, req).reduce((s, p) => s + p.cost, 0);
}

export function ceilTo(n: number, unit: number): number {
  return Math.ceil(n / unit) * unit;
}
export function floorTo(n: number, unit: number): number {
  return Math.floor(n / unit) * unit;
}

/** 가격대에 맞는 자연스러운 반올림 단위 */
export function priceUnit(n: number): number {
  return n >= 500000 ? 50000 : 10000;
}

export type SaleOutcome = 'sold' | 'boot_fail' | 'refused_price' | 'refused_perf' | 'refused_unhappy' | 'invalid_locked';

/** 별점 → 평판 변화 */
export function reputationDelta(outcome: SaleOutcome, stars: number, quantity = 1): number {
  if (outcome === 'boot_fail') return -3;
  if (outcome === 'invalid_locked') return 0;
  if (outcome !== 'sold') return -2;
  let d = stars >= 5 ? 3 : stars >= 4.5 ? 2 : stars >= 4 ? 1 : stars >= 3 ? 0 : -1;
  if (quantity >= 5 && stars >= 4) d += 1; // 대량 주문 만족 보너스
  return d;
}

/** 흥정: 손님이 제시하는 가격. 더 이상 흥정하지 않으면 null */
export function haggleCounter(
  haggle: { rounds: number; discount: [number, number] },
  askPrice: number,
  round: number,
  rand: () => number,
): number | null {
  if (round >= haggle.rounds) return null;
  const [lo, hi] = haggle.discount;
  const d = lo + (hi - lo) * rand();
  return floorTo(askPrice * (1 - d), 10000);
}
