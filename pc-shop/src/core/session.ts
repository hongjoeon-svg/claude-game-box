// 가게 진행 상태: 돈·평판·재고·하루 사이클.
// state 는 평범한 JSON 객체라 4단계에서 저장소 래퍼로 그대로 저장/복원할 수 있습니다.
import type { Catalog } from './catalog';
import { isPartUnlocked } from './catalog';
import type { Entitlements } from './entitlements';
import { createEntitlements } from './entitlements';
import { generateRequest } from './request';
import type { SaleResult } from './satisfaction';
import type { Part } from './types';
import { Visit } from './visit';
import {
  MAX_SHOP_LEVEL, appealOf, decorDef, levelDef, starBonusFor, upgradeDef, type UpgradeId,
} from './shop';
import { createRng } from './rng';
import {
  QUICK_ORDER_MARKUP, QUICK_ORDER_MARKUP_PARTNER, addStock, mergeInto, quickOrderPrice, starterInventory, stockOf, takeStock,
  type Inventory,
} from './inventory';
import {
  CLOSE_TIME, LAST_CALL, OPEN_TIME, TIME_COST, dailyDeal, rentFor, unlocksBetween, wholesalePrice,
  type DailyDeal, type Unlocks,
} from './day';

export const STARTING_MONEY = 1_000_000;
/** 입소문 시작값 (별 4개 = 보통) */
export const BUZZ_START = 4;

/** 입소문 → 손님 도착 간격 배율 (별 5 → 0.8배, 별 3 → 1.3배) */
export function buzzArrivalMul(buzz: number): number {
  return Math.max(0.8, Math.min(1.4, 1 + (4 - buzz) * 0.25));
}

export function buzzLabel(buzz: number): string {
  return buzz >= 4.6 ? '자자함' : buzz >= 4.2 ? '좋음' : buzz >= 3.6 ? '보통' : '나쁨';
}

export interface SaleRecord {
  archetypeId: string;
  outcome: SaleResult['outcome'] | 'declined';
  stars: number;
  revenue: number;
  profit: number;
}

export interface DayStats {
  revenue: number;
  /** 판매된 부품의 도매 원가 */
  cogs: number;
  /** 퀵 주문 할증분 */
  quickExtra: number;
  served: number;
  sold: number;
  starsSum: number;
  bootFails: number;
  repStart: number;
  /** 오늘 팔려나간 부품 (다시 채우기용) */
  soldParts: Inventory;
  sales: SaleRecord[];
}

export type DayPhase = 'closed' | 'open';

export interface SessionState {
  money: number;
  reputation: number;
  /** 다음 손님 시드 */
  seed: number;
  served: number;
  sold: number;
  /** 0 = 개업 전 */
  day: number;
  /** 오늘 영업 시각 (분) */
  minute: number;
  phase: DayPhase;
  inventory: Inventory;
  /** 다음 날 아침 입고 예정 */
  pending: Inventory;
  /** 오늘 밤 이미 도매 주문을 넣었는지 */
  orderedTonight: boolean;
  shopLevel: number;
  /** 산 장비 */
  upgrades: UpgradeId[];
  /** 산 꾸미기 아이템 */
  ownedDecor: string[];
  /** 가게에 놓은 꾸미기 아이템 (칸 수 제한) */
  placedDecor: string[];
  /** 입소문: 최근 손님 별점의 이동 평균 (손님이 오는 간격에 영향) */
  buzz: number;
  /** 이미 본 튜토리얼 */
  tutorial: string[];
  today: DayStats;
}

export type BuyResult = { ok: true } | { ok: false; reason: 'money' | 'rep' | 'owned' | 'max' | 'phase' | 'slots' | 'locked' | 'unknown' };

export interface DaySummary {
  day: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  quickExtra: number;
  rent: number;
  netProfit: number;
  served: number;
  sold: number;
  avgStars: number;
  bootFails: number;
  repBefore: number;
  repAfter: number;
  unlocks: Unlocks;
  moneyAfter: number;
  buzz: number;
  sales: SaleRecord[];
}

export interface MorningReport {
  day: number;
  delivered: Inventory;
  deal: DailyDeal | null;
}

export type OrderResult = { ok: true; total: number } | { ok: false; reason: 'money' | 'locked' | 'empty' | 'already' | 'phase' };

function emptyStats(rep: number): DayStats {
  return { revenue: 0, cogs: 0, quickExtra: 0, served: 0, sold: 0, starsSum: 0, bootFails: 0, repStart: rep, soldParts: {}, sales: [] };
}

export function newSessionState(cat: Catalog, init?: Partial<SessionState>): SessionState {
  return {
    money: STARTING_MONEY,
    reputation: 0,
    seed: 1,
    served: 0,
    sold: 0,
    day: 0,
    minute: OPEN_TIME,
    phase: 'closed',
    inventory: {},
    // 개업 첫날 아침에 기본 부품이 들어옴
    pending: starterInventory(cat),
    orderedTonight: false,
    shopLevel: 1,
    upgrades: [],
    ownedDecor: [],
    placedDecor: [],
    buzz: BUZZ_START,
    tutorial: [],
    today: emptyStats(init?.reputation ?? 0),
    ...init,
  };
}

export class ShopSession {
  state: SessionState;
  readonly entitlements: Entitlements;
  /** 상태가 바뀔 때마다 호출 (자동 저장용) */
  onChange?: () => void;

  constructor(private readonly cat: Catalog, init?: Partial<SessionState>, entitlements?: Entitlements) {
    this.state = newSessionState(cat, init);
    this.entitlements = entitlements ?? createEntitlements('paid');
  }

  private changed() {
    this.onChange?.();
  }

  // ───────── 조회 ─────────

  has(u: UpgradeId): boolean {
    return this.state.upgrades.includes(u);
  }

  get level() {
    return levelDef(this.state.shopLevel);
  }

  get appeal(): number {
    return appealOf(this.state.placedDecor);
  }

  get starBonus(): number {
    return starBonusFor(this.appeal);
  }

  stock(id: string): number {
    return stockOf(this.state.inventory, id);
  }

  isAvailable(p: Part): boolean {
    return isPartUnlocked(p, this.state.reputation, this.entitlements);
  }

  /** 오늘의 도매 특가 (마감 후 주문에 적용) */
  get deal(): DailyDeal | null {
    return dailyDeal(this.cat, Math.max(1, this.state.day), (p) => this.isAvailable(p));
  }

  unitWholesale(p: Part): number {
    const base = wholesalePrice(p, this.deal);
    return this.has('wholesale_vip') ? Math.round((base * 0.95) / 100) * 100 : base;
  }

  /** 임대료 + 매일 나가는 비용(알바비 등) */
  get rent(): number {
    const daily = this.state.upgrades.reduce((s, id) => s + (upgradeDef(id)?.daily ?? 0), 0);
    return rentFor(this.state.shopLevel) + daily;
  }

  canAcceptCustomer(): boolean {
    return this.state.phase === 'open' && this.state.minute < LAST_CALL;
  }

  // ───────── 하루 흐름 ─────────

  /** 아침: 입고 처리 후 문을 연다 */
  startDay(): MorningReport {
    if (this.state.phase !== 'closed') throw new Error('이미 영업 중');
    const s = this.state;
    s.day++;
    s.minute = OPEN_TIME;
    s.phase = 'open';
    s.orderedTonight = false;
    const delivered = s.pending;
    mergeInto(s.inventory, delivered);
    s.pending = {};
    s.today = emptyStats(s.reputation);
    this.changed();
    return { day: s.day, delivered, deal: this.deal };
  }

  /** 다음 손님 입장 (시계가 흐름) */
  nextVisit(archetypeId?: string): Visit {
    const s = this.state;
    const seed = s.seed++;
    if (s.phase === 'open') {
      const [lo, hi] = TIME_COST.arrivalGap;
      // 첫 손님은 개점 직후
      const gap = s.today.served === 0 ? 5 : Math.round(createRng(seed * 31 + 7).int(lo, hi) * this.level.arrivalMul * buzzArrivalMul(s.buzz));
      s.minute = Math.min(CLOSE_TIME, s.minute + gap + TIME_COST.talk);
    }
    const request = generateRequest(this.cat, {
      seed,
      reputation: s.reputation,
      archetypeId,
      entitlements: this.entitlements,
      clueBonus: this.has('diag_kit') ? 0.3 : 0,
    });
    return new Visit(this.cat, request, {
      reputation: s.reputation,
      entitlements: this.entitlements,
      stock: (id) => this.stock(id),
      starBonus: this.starBonus,
      repairTestMinutes: this.has('diag_kit') ? 5 : undefined,
    });
  }

  /** 수리 진단 등에 쓴 시간 */
  spendTime(min: number): void {
    this.tick(min);
  }

  private tick(min: number) {
    if (this.state.phase === 'open') this.state.minute = Math.min(CLOSE_TIME, this.state.minute + min);
  }

  /** 전원 테스트에 쓴 시간 */
  recordPowerOn(ok: boolean): void {
    if (this.has('test_bench')) this.tick(5);
    else this.tick(TIME_COST.powerOn + (ok ? 0 : TIME_COST.bootFailExtra));
    if (!ok) this.state.today.bootFails++;
  }

  /** 퀵 주문: 비싸지만 바로 들어옴 */
  quickOrderCost(p: Part, qty: number): number {
    return quickOrderPrice(p, qty, this.has('quick_partner') ? QUICK_ORDER_MARKUP_PARTNER : QUICK_ORDER_MARKUP);
  }

  quickOrder(p: Part, qty: number): boolean {
    const price = this.quickOrderCost(p, qty);
    if (qty <= 0 || this.state.money < price || !this.isAvailable(p)) return false;
    this.state.money -= price;
    addStock(this.state.inventory, p.id, qty);
    this.state.today.quickExtra += price - p.cost * qty;
    this.tick(this.has('quick_partner') ? 10 : TIME_COST.quickOrder);
    this.changed();
    return true;
  }

  /** 응대 결과 반영: 판매되면 재고 차감, 매출 입금 */
  completeVisit(result: SaleResult, visit?: Visit): { money: number; reputation: number } {
    const s = this.state;
    const t = s.today;
    s.served++;
    t.served++;
    if (result.outcome === 'sold') {
      s.sold++;
      t.sold++;
      t.starsSum += result.stars;
      if (visit) {
        const qty = visit.request.quantity;
        for (const p of visit.newParts()) {
          // 조립 단계에서 재고를 확인하므로 정상적으로는 항상 성공
          takeStock(s.inventory, p.id, Math.min(qty, this.stock(p.id)));
          addStock(t.soldParts, p.id, qty);
        }
      }
      s.money += result.revenue;
      t.revenue += result.revenue;
      t.cogs += result.revenue - result.profit;
    }
    t.sales.push({
      archetypeId: visit?.request.archetypeId ?? '',
      outcome: result.outcome,
      stars: result.stars,
      revenue: result.outcome === 'sold' ? result.revenue : 0,
      profit: result.outcome === 'sold' ? result.profit : 0,
    });
    s.reputation = Math.max(0, s.reputation + result.repDelta);
    // 판매 못 하면 별 1개로 소문남
    const heard = result.outcome === 'sold' ? result.stars : 1;
    s.buzz = Math.round((s.buzz * 0.8 + heard * 0.2) * 100) / 100;
    this.tick(this.has('assistant') ? 10 : TIME_COST.saleWrapUp);
    this.changed();
    return { money: s.money, reputation: s.reputation };
  }

  /** 손님을 정중히 돌려보냄 (재고·돈 부족 등). 평판 변화 없음, 시간만 씀 */
  declineVisit(visit: Visit): void {
    const s = this.state;
    s.served++;
    s.today.served++;
    s.today.sales.push({ archetypeId: visit.request.archetypeId, outcome: 'declined', stars: 0, revenue: 0, profit: 0 });
    this.tick(5);
    this.changed();
  }

  /** 튜토리얼을 처음 보는 거면 true (본 것으로 기록) */
  markTutorial(id: string): boolean {
    if (this.state.tutorial.includes(id)) return false;
    this.state.tutorial.push(id);
    this.changed();
    return true;
  }

  /** 하위 호환 (2단계 API) */
  apply(result: SaleResult): { money: number; reputation: number } {
    return this.completeVisit(result);
  }

  /** 마감: 임대료 내고 정산서 */
  closeDay(): DaySummary {
    const s = this.state;
    if (s.phase !== 'open') throw new Error('영업 중이 아님');
    s.phase = 'closed';
    const t = s.today;
    const rent = this.rent;
    s.money -= rent;
    const grossProfit = t.revenue - t.cogs;
    this.changed();
    return {
      day: s.day,
      revenue: t.revenue,
      cogs: t.cogs,
      grossProfit,
      quickExtra: t.quickExtra,
      rent,
      netProfit: grossProfit - t.quickExtra - rent,
      served: t.served,
      sold: t.sold,
      avgStars: t.sold ? t.starsSum / t.sold : 0,
      bootFails: t.bootFails,
      repBefore: t.repStart,
      repAfter: s.reputation,
      unlocks: unlocksBetween(this.cat, t.repStart, s.reputation),
      moneyAfter: s.money,
      buzz: s.buzz,
      sales: t.sales,
    };
  }

  /** 도매 주문서 합계 */
  orderTotal(cart: Inventory): number {
    let total = 0;
    for (const [id, n] of Object.entries(cart)) {
      const p = this.cat.byId.get(id);
      if (p && n > 0) total += this.unitWholesale(p) * n;
    }
    return total;
  }

  /** 마감 후 도매 주문: 돈은 지금 나가고, 물건은 내일 아침 도착 */
  placeOrder(cart: Inventory): OrderResult {
    const s = this.state;
    if (s.phase !== 'closed' || s.day === 0) return { ok: false, reason: 'phase' };
    if (s.orderedTonight) return { ok: false, reason: 'already' };
    const lines = Object.entries(cart).filter(([, n]) => n > 0);
    if (!lines.length) return { ok: false, reason: 'empty' };
    for (const [id] of lines) {
      const p = this.cat.byId.get(id);
      if (!p || !this.isAvailable(p)) return { ok: false, reason: 'locked' };
    }
    const total = this.orderTotal(cart);
    if (total > s.money) return { ok: false, reason: 'money' };
    s.money -= total;
    for (const [id, n] of lines) addStock(s.pending, id, n);
    s.orderedTonight = true;
    this.changed();
    return { ok: true, total };
  }

  // ───────── 가게 관리 (마감 후) ─────────

  private canBuy(cost: number, minRep = 0): BuyResult | null {
    if (this.state.phase !== 'closed' || this.state.day === 0) return { ok: false, reason: 'phase' };
    if (this.state.reputation < minRep) return { ok: false, reason: 'rep' };
    if (this.state.money < cost) return { ok: false, reason: 'money' };
    return null;
  }

  /** 다음 규모로 확장 */
  buyExpansion(): BuyResult {
    if (this.state.shopLevel >= MAX_SHOP_LEVEL) return { ok: false, reason: 'max' };
    const next = levelDef(this.state.shopLevel + 1);
    const no = this.canBuy(next.cost, next.minRep);
    if (no) return no;
    this.state.money -= next.cost;
    this.state.shopLevel++;
    this.changed();
    return { ok: true };
  }

  buyUpgrade(id: UpgradeId): BuyResult {
    const u = upgradeDef(id);
    if (!u) return { ok: false, reason: 'unknown' };
    if (this.has(id)) return { ok: false, reason: 'owned' };
    const no = this.canBuy(u.cost, u.minRep);
    if (no) return no;
    this.state.money -= u.cost;
    this.state.upgrades.push(id);
    this.changed();
    return { ok: true };
  }

  decorAvailable(id: string): boolean {
    const d = decorDef(id);
    return !!d && (!d.pack || this.entitlements.has(d.pack));
  }

  /** 꾸미기 아이템 구매 (빈 칸이 있으면 바로 배치) */
  buyDecor(id: string): BuyResult {
    const d = decorDef(id);
    if (!d) return { ok: false, reason: 'unknown' };
    if (!this.decorAvailable(id)) return { ok: false, reason: 'locked' };
    if (this.state.ownedDecor.includes(id)) return { ok: false, reason: 'owned' };
    const no = this.canBuy(d.cost, d.minRep ?? 0);
    if (no) return no;
    this.state.money -= d.cost;
    this.state.ownedDecor.push(id);
    if (this.state.placedDecor.length < this.level.decorSlots) this.state.placedDecor.push(id);
    this.changed();
    return { ok: true };
  }

  /** 놓기 ↔ 치우기 */
  toggleDecor(id: string): BuyResult {
    const s = this.state;
    if (!s.ownedDecor.includes(id)) return { ok: false, reason: 'unknown' };
    const i = s.placedDecor.indexOf(id);
    if (i >= 0) s.placedDecor.splice(i, 1);
    else {
      if (s.placedDecor.length >= this.level.decorSlots) return { ok: false, reason: 'slots' };
      s.placedDecor.push(id);
    }
    this.changed();
    return { ok: true };
  }

}
