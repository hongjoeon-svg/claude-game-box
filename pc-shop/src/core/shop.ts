// 가게 확장·장비·꾸미기
import shopJson from '../data/shop.json';

export interface ShopLevelDef {
  level: number;
  name: string;
  cost: number;
  minRep: number;
  /** 하루 임대료 */
  rent: number;
  /** 손님 도착 간격 배율 (작을수록 손님이 자주 옴) */
  arrivalMul: number;
  /** 꾸미기 아이템을 놓을 수 있는 칸 수 */
  decorSlots: number;
}

export type UpgradeId = 'test_bench' | 'diag_kit' | 'quick_partner' | 'assistant' | 'wholesale_vip';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  cost: number;
  minRep: number;
  /** 매일 나가는 비용 */
  daily?: number;
}

export type DecorSpot = 'floor' | 'wall' | 'counter' | 'shelf';

export interface DecorDef {
  id: string;
  name: string;
  /** 플레이스홀더 이모지 (텍스처 키는 decor_<id>) */
  icon: string;
  cost: number;
  /** 분위기 점수 */
  appeal: number;
  spot: DecorSpot;
  minRep?: number;
  pack?: string;
}

export interface ShopDefs {
  levels: ShopLevelDef[];
  upgrades: UpgradeDef[];
  decor: DecorDef[];
}

export const SHOP: ShopDefs = shopJson as ShopDefs;
export const MAX_SHOP_LEVEL = SHOP.levels.length;

/** 분위기 점수 1점당 별점 보너스, 최대치 */
export const APPEAL_STAR_BONUS = 0.06;
export const MAX_APPEAL_BONUS = 0.6;

export function levelDef(level: number): ShopLevelDef {
  return SHOP.levels[Math.max(0, Math.min(SHOP.levels.length - 1, level - 1))];
}

export function upgradeDef(id: string): UpgradeDef | undefined {
  return SHOP.upgrades.find((u) => u.id === id);
}

export function decorDef(id: string): DecorDef | undefined {
  return SHOP.decor.find((d) => d.id === id);
}

export function appealOf(placed: string[]): number {
  return placed.reduce((s, id) => s + (decorDef(id)?.appeal ?? 0), 0);
}

export function starBonusFor(appeal: number): number {
  return Math.min(MAX_APPEAL_BONUS, appeal * APPEAL_STAR_BONUS);
}
