// 밸런스 확인용 자동 플레이 봇 (Phaser 없이 코어만 사용)
// "적당히 잘하는 플레이어"를 흉내 내서 며칠 동안 가게를 운영하고 하루 정산을 모읍니다.
import {
  CATEGORIES, MAX_SHOP_LEVEL, SHOP, TESTABLE, createRng, levelDef, restockSoldPlan, solveCheapest, unlockedFilter,
  type Catalog, type DaySummary, type Inventory, type Part, type ShopSession, type Visit,
} from '../core';

export interface BotOptions {
  /** 판매가 = 적정가 × markup (예산 한도 안에서) */
  markup?: number;
  /** 수리 때 원인 찾는 데 쓰는 평균 테스트 횟수 (서툴수록 큼) */
  testsPerFault?: number;
  /** 장비·확장을 사도 남겨둘 최소 현금 */
  reserve?: number;
  /** 가게 관리(확장·장비·꾸미기)를 하는지 */
  invest?: boolean;
  seed?: number;
}

export interface DayLog extends DaySummary {
  money: number;
  reputation: number;
  shopLevel: number;
  upgrades: number;
  decor: number;
  repairs: number;
  repairStars: number;
  declined: number;
  orderTotal: number;
}

/** 손님 한 명 응대. 판매하면 true */
function serve(cat: Catalog, s: ShopSession, v: Visit, o: Required<BotOptions>, rng: ReturnType<typeof createRng>): 'sold' | 'lost' | 'declined' {
  const qty = v.request.quantity;
  if (v.isRepair) {
    // 점검 → 고장 부위 찾기(테스트에 시간 씀) → 교체/청소
    s.spendTime(v.inspect().minutes);
    for (const f of v.request.repair!.faults) {
      const tests = Math.max(1, Math.round(o.testsPerFault + (rng.next() - 0.5)));
      if (TESTABLE.includes(f.category)) for (let i = 0; i < tests; i++) s.spendTime(v.test(f.category).minutes);
      else s.spendTime(10 * tests); // 테스터로 못 재는 부위는 바꿔 끼워 보며 확인
      if (f.kind === 'dust') { s.spendTime(v.clean(f.category)); continue; }
      const part = cat.byId.get(f.partId)!;
      if (s.stock(part.id) < 1 && !s.quickOrder(part, 1)) { s.declineVisit(v); return 'declined'; }
      v.place(part);
    }
  } else {
    const sol = solveCheapest(cat, {
      targets: v.request.targets, prefs: v.request.prefs, filter: unlockedFilter(s.state.reputation, s.entitlements),
      locked: v.request.locked, existing: v.request.existing,
    });
    if (!sol) { s.declineVisit(v); return 'declined'; }
    const parts = (Object.values(sol.build) as (Part | undefined)[]).filter((p): p is Part => !!p && !v.isLocked(p.category) && !v.isExisting(p));
    // 재고 부족분은 퀵 주문. 돈이 모자라면 돌려보냄
    const shortCost = parts.reduce((sum, p) => sum + (qty > s.stock(p.id) ? s.quickOrderCost(p, qty - s.stock(p.id)) : 0), 0);
    if (shortCost > s.state.money) { s.declineVisit(v); return 'declined'; }
    for (const p of parts) if (qty > s.stock(p.id)) s.quickOrder(p, qty - s.stock(p.id));
    for (const c of CATEGORIES) { const p = sol.build[c] as Part | undefined; if (p && !v.isLocked(c)) v.place(p); }
  }
  const pr = v.powerOn();
  s.recordPowerOn(pr.ok);
  if (!pr.ok) { s.declineVisit(v); return 'declined'; }
  const unlimited = v.archetype.budgetMode === 'unlimited';
  const target = Math.round((v.fairPrice * o.markup) / 10000) * 10000;
  const price = unlimited ? target : Math.min(target, Math.floor(v.maxAcceptable / 10000) * 10000);
  let r = v.offer(Math.max(10000, price));
  while (r.kind === 'counter') r = v.respond(true);
  s.completeVisit(r.result, v);
  return r.result.outcome === 'sold' ? 'sold' : 'lost';
}

/** 다음 날 재고 주문: 오늘 팔린 만큼 + 자주 쓰는 부품 최소 수량 유지 */
function restock(cat: Catalog, s: ShopSession): number {
  const avail = (id: string) => s.isAvailable(cat.byId.get(id)!);
  const cart: Inventory = restockSoldPlan(s.state.today.soldParts, avail);
  const topTier = Math.max(...cat.parts.filter((p) => s.isAvailable(p)).map((p) => p.tier));
  for (const p of cat.parts) {
    if (!s.isAvailable(p) || p.pack || p.tier < topTier - 1) continue;
    const want = 1 - s.stock(p.id) - (cart[p.id] ?? 0);
    if (want > 0) cart[p.id] = (cart[p.id] ?? 0) + want;
  }
  // 돈의 60%까지만 씀: 비싼 것부터 뺌
  const budget = s.state.money * 0.6;
  const ids = Object.keys(cart).sort((a, b) => cat.byId.get(b)!.cost - cat.byId.get(a)!.cost);
  while (s.orderTotal(cart) > budget && ids.length) {
    const id = ids[0];
    if (--cart[id] <= 0) { delete cart[id]; ids.shift(); }
  }
  const r = s.placeOrder(cart);
  return r.ok ? r.total : 0;
}

/** 가게 관리: 쓸모 있는 순서로 산다 */
function invest(s: ShopSession, reserve: number) {
  const spare = () => s.state.money - reserve;
  const order = ['test_bench', 'diag_kit', 'quick_partner', 'assistant', 'wholesale_vip'] as const;
  for (const id of order) {
    const u = SHOP.upgrades.find((x) => x.id === id)!;
    if (!s.has(id) && spare() >= u.cost) s.buyUpgrade(id);
  }
  if (s.state.shopLevel < MAX_SHOP_LEVEL && spare() >= levelDef(s.state.shopLevel + 1).cost) s.buyExpansion();
  for (const d of [...SHOP.decor].sort((a, b) => b.appeal / b.cost - a.appeal / a.cost)) {
    if (!s.decorAvailable(d.id) || s.state.ownedDecor.includes(d.id)) continue;
    if (s.state.placedDecor.length >= s.level.decorSlots) break;
    if (spare() >= d.cost) s.buyDecor(d.id);
  }
}

export function runBot(cat: Catalog, s: ShopSession, days: number, opts: BotOptions = {}): DayLog[] {
  const o: Required<BotOptions> = { markup: 1, testsPerFault: 1.5, reserve: 1_500_000, invest: true, seed: 1, ...opts };
  const rng = createRng(o.seed);
  const logs: DayLog[] = [];
  for (let d = 0; d < days; d++) {
    s.startDay();
    let repairs = 0, repairStars = 0, declined = 0;
    while (s.canAcceptCustomer()) {
      const v = s.nextVisit();
      const out = serve(cat, s, v, o, rng);
      if (out === 'declined') declined++;
      if (v.isRepair && out !== 'declined') { repairs++; repairStars += v.result?.stars ?? 0; }
    }
    const sum = s.closeDay();
    if (o.invest) invest(s, o.reserve);
    const orderTotal = restock(cat, s);
    logs.push({
      ...sum, money: s.state.money, reputation: s.state.reputation, shopLevel: s.state.shopLevel,
      upgrades: s.state.upgrades.length, decor: s.state.placedDecor.length,
      repairs, repairStars: repairs ? repairStars / repairs : 0, declined, orderTotal,
    });
  }
  return logs;
}

export function formatLog(l: DayLog): string {
  const man = (n: number) => `${Math.round(n / 10000)}만`;
  return [
    `D${String(l.day).padStart(2)}`, `손님${String(l.served).padStart(2)}`, `판매${String(l.sold).padStart(2)}`,
    `★${l.avgStars.toFixed(1)}`, `매출${man(l.revenue).padStart(6)}`, `순익${man(l.netProfit).padStart(6)}`,
    `임대${man(l.rent)}`, `퀵할증${man(l.quickExtra).padStart(4)}`, `주문${man(l.orderTotal).padStart(5)}`, `돈${man(l.money).padStart(7)}`,
    `평판${String(l.reputation).padStart(4)}`, `Lv${l.shopLevel}`, `장비${l.upgrades}`, `꾸밈${l.decor}`,
    `수리${l.repairs}(★${l.repairStars.toFixed(1)})`, `거절${l.declined}`,
  ].join(' ');
}
