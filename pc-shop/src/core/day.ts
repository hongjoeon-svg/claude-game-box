// 하루 사이클: 영업 시계, 시간 소모, 임대료, 오늘의 특가, 해금 알림
import type { Catalog } from './catalog';
import { TIER_UNLOCK_REP } from './catalog';
import type { Archetype, Part, Tier } from './types';
import { createRng } from './rng';
import { levelDef } from './shop';

/** 분 단위 (0 = 자정) */
export const OPEN_TIME = 10 * 60;
/** 이 시각 이후엔 새 손님이 오지 않음 */
export const LAST_CALL = 18 * 60 + 30;
export const CLOSE_TIME = 19 * 60;

/** 행동별 소요 시간(분). 실시간이 아니라 행동할 때마다 시계가 흐름 */
export const TIME_COST = {
  arrivalGap: [10, 30] as [number, number],
  talk: 10,
  powerOn: 10,
  bootFailExtra: 10,
  saleWrapUp: 20,
  quickOrder: 20,
};

/** 1칸 가게 하루 임대료 */
export const BASE_RENT = 50_000;

export function formatClock(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = Math.floor(minute % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 가게 규모별 하루 임대료 (shop.json) */
export function rentFor(shopLevel = 1): number {
  return levelDef(shopLevel).rent;
}

export interface DailyDeal {
  partId: string;
  /** 도매가 할인율 */
  discount: number;
}

/** 날짜별로 정해지는 오늘의 도매 특가 (해금된 부품 중 하나) */
export function dailyDeal(cat: Catalog, day: number, isAvailable: (p: Part) => boolean): DailyDeal | null {
  const pool = cat.parts.filter(isAvailable);
  if (!pool.length) return null;
  const rng = createRng(day * 7919 + 13);
  return { partId: rng.pick(pool).id, discount: rng.pick([0.1, 0.15, 0.2]) };
}

export function wholesalePrice(part: Part, deal: DailyDeal | null): number {
  const d = deal && deal.partId === part.id ? deal.discount : 0;
  return Math.round((part.cost * (1 - d)) / 100) * 100;
}

export interface Unlocks {
  tiers: Tier[];
  parts: Part[];
  archetypes: Archetype[];
}

/** 평판이 before → after 로 오르면서 새로 열린 것들 */
export function unlocksBetween(cat: Catalog, before: number, after: number): Unlocks {
  const tiers = ([1, 2, 3, 4, 5] as Tier[]).filter((t) => TIER_UNLOCK_REP[t] > before && TIER_UNLOCK_REP[t] <= after);
  return {
    tiers,
    parts: cat.parts.filter((p) => tiers.includes(p.tier) && !p.pack),
    archetypes: cat.archetypes.filter((a) => a.minRep > before && a.minRep <= after),
  };
}

/** 다음 해금까지 (없으면 null) */
export function nextUnlock(cat: Catalog, rep: number): { rep: number; label: string } | null {
  const candidates: { rep: number; label: string }[] = [];
  for (const t of [2, 3, 4, 5] as Tier[]) if (TIER_UNLOCK_REP[t] > rep) candidates.push({ rep: TIER_UNLOCK_REP[t], label: `${t}티어 부품` });
  for (const a of cat.archetypes) if (a.minRep > rep) candidates.push({ rep: a.minRep, label: `새 손님: ${a.name}` });
  candidates.sort((a, b) => a.rep - b.rep);
  return candidates[0] ?? null;
}
