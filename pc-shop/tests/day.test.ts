import { describe, expect, it } from 'vitest';
import {
  CLOSE_TIME, LAST_CALL, OPEN_TIME, ShopSession, STARTING_MONEY, QUICK_ORDER_MARKUP,
  addStock, dailyDeal, formatClock, nextUnlock, quickOrderPrice, restockSoldPlan, solveCheapest,
  starterInventory, takeStock, unlockedFilter, unlocksBetween, wholesalePrice, type Build, type Part, type Visit,
} from '../src/core';
import { cat } from './helpers';

const fill = (v: Visit, b: Build) => {
  for (const p of Object.values(b)) if (p && !v.isLocked((p as Part).category)) v.place(p as Part);
};
const solFor = (v: Visit, rep = 0) =>
  solveCheapest(cat, { targets: v.request.targets, prefs: v.request.prefs, filter: unlockedFilter(rep), locked: v.request.locked, existing: v.request.existing })!.build;

/** 손님 1명을 끝까지 응대 (적정가에 판매 시도) */
function serve(s: ShopSession, archetypeId = 'student_gamer') {
  const v = s.nextVisit(archetypeId);
  const build = solFor(v, s.state.reputation);
  for (const sh of Object.values(build)) {
    const p = sh as Part | undefined;
    if (p && !v.isExisting(p) && s.stock(p.id) < v.request.quantity) s.quickOrder(p, v.request.quantity - s.stock(p.id));
  }
  fill(v, build);
  const boot = v.powerOn();
  s.recordPowerOn(boot.ok);
  const r = v.offer(Math.min(v.fairPrice, v.maxAcceptable));
  if (r.kind !== 'final') throw new Error('흥정 손님 아님');
  s.completeVisit(r.result, v);
  return { v, result: r.result };
}

describe('재고', () => {
  it('추가·차감, 모자라면 차감하지 않음', () => {
    const inv = {};
    addStock(inv, 'a', 2);
    expect(takeStock(inv, 'a', 3)).toBe(false);
    expect(takeStock(inv, 'a', 2)).toBe(true);
    expect(inv).toEqual({});
  });

  it('개업 재고는 1티어 부품 2개씩, 확장팩 부품 제외', () => {
    const inv = starterInventory(cat);
    const ids = Object.keys(inv);
    expect(ids.length).toBeGreaterThan(10);
    expect(ids.every((id) => cat.byId.get(id)!.tier === 1 && !cat.byId.get(id)!.pack)).toBe(true);
  });

  it('퀵 주문은 도매가보다 비싸다', () => {
    const p = cat.byCategory.gpu[0];
    expect(quickOrderPrice(p, 2)).toBeGreaterThanOrEqual(Math.floor(p.cost * QUICK_ORDER_MARKUP / 1000) * 1000 * 2);
    expect(quickOrderPrice(p)).toBeGreaterThan(p.cost);
  });

  it('팔린 만큼 다시 채우기: 해금 안 된 건 빼고', () => {
    expect(restockSoldPlan({ a: 2, b: 1, c: 0 }, (id) => id !== 'b')).toEqual({ a: 2 });
  });
});

describe('시계·특가·해금', () => {
  it('시계 표시', () => {
    expect(formatClock(OPEN_TIME)).toBe('10:00');
    expect(formatClock(LAST_CALL)).toBe('18:30');
  });

  it('특가는 날짜마다 정해지고 할인가가 적용된다', () => {
    const avail = (p: Part) => p.tier === 1;
    const d1 = dailyDeal(cat, 3, avail)!;
    expect(dailyDeal(cat, 3, avail)).toEqual(d1);
    const p = cat.byId.get(d1.partId)!;
    expect(p.tier).toBe(1);
    expect(wholesalePrice(p, d1)).toBeLessThan(p.cost);
    const other = cat.parts.find((x) => x.id !== p.id)!;
    expect(wholesalePrice(other, d1)).toBe(Math.round(other.cost / 100) * 100);
  });

  it('평판 경계를 넘으면 해금 목록', () => {
    const u = unlocksBetween(cat, 10, 20);
    expect(u.tiers).toEqual([2]);
    expect(u.parts.length).toBeGreaterThan(0);
    expect(u.archetypes.map((a) => a.id)).toEqual(expect.arrayContaining(['youtuber_editor', 'studio_dweller', 'upgrade']));
    expect(unlocksBetween(cat, 20, 20).tiers).toEqual([]);
  });

  it('다음 해금 안내', () => {
    expect(nextUnlock(cat, 0)!.rep).toBe(5);
    expect(nextUnlock(cat, 1000)).toBeNull();
  });
});

describe('하루 사이클', () => {
  it('개업 첫날 아침에 기본 재고가 입고된다', () => {
    const s = new ShopSession(cat);
    expect(s.state.day).toBe(0);
    const m = s.startDay();
    expect(m.day).toBe(1);
    expect(Object.keys(m.delivered).length).toBeGreaterThan(0);
    expect(s.state.inventory).toEqual(starterInventory(cat));
    expect(s.state.minute).toBe(OPEN_TIME);
    expect(() => s.startDay()).toThrow();
  });

  it('재고 없는 부품은 조립대에 못 올린다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    const v = s.nextVisit('student_gamer');
    const tier2 = cat.parts.find((p) => p.tier === 2)!;
    expect(v.place(tier2)).toEqual({ ok: false, reason: 'out_of_stock' });
  });

  it('판매하면 매출이 들어오고 재고가 빠진다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    const before = { ...s.state.inventory };
    const money0 = s.state.money;
    const { v, result } = serve(s);
    expect(result.outcome).toBe('sold');
    expect(s.state.money).toBe(money0 + result.revenue);
    for (const p of Object.values(v.build).filter(Boolean)) expect(s.stock((p as Part).id)).toBe((before[(p as Part).id] ?? 0) - 1);
    expect(s.state.today.soldParts[(v.build.cpu as Part).id]).toBe(1);
  });

  it('대량 주문은 대수만큼 재고가 없으면 판매 불가 → 퀵 주문으로 해결', () => {
    const s = new ShopSession(cat);
    s.startDay();
    const v = s.nextVisit('office_bulk');
    expect(v.request.quantity).toBeGreaterThan(2);
    fill(v, solFor(v));
    expect(v.powerOn().ok).toBe(true);
    const short = v.stockShortage();
    expect(short.length).toBeGreaterThan(0);
    expect(() => v.offer(v.fairPrice)).toThrow();
    const money0 = s.state.money;
    for (const sh of short) expect(s.quickOrder(sh.part, sh.need - sh.have)).toBe(true);
    expect(v.stockShortage()).toEqual([]);
    expect(s.state.money).toBeLessThan(money0);
    expect(s.state.today.quickExtra).toBeGreaterThan(0);
  });

  it('손님을 돌려보내면 평판·돈 변화 없이 손님 수만 늘어난다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    const v = s.nextVisit('office_bulk');
    const before = { ...s.state };
    s.declineVisit(v);
    expect(s.state.money).toBe(before.money);
    expect(s.state.reputation).toBe(before.reputation);
    expect(s.state.today.served).toBe(1);
    expect(s.state.today.sales[0].outcome).toBe('declined');
  });

  it('손님을 받을수록 시계가 흐르고, 마감 시간이 지나면 손님이 안 온다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    let n = 0;
    while (s.canAcceptCustomer() && n < 30) {
      serve(s);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(9);
    expect(s.state.minute).toBeGreaterThanOrEqual(LAST_CALL);
    expect(s.state.minute).toBeLessThanOrEqual(CLOSE_TIME);
  });

  it('마감 정산: 순이익 = 매출 − 원가 − 퀵 할증 − 임대료', () => {
    const s = new ShopSession(cat);
    s.startDay();
    serve(s);
    serve(s);
    const money = s.state.money;
    const sum = s.closeDay();
    expect(sum.sold).toBe(2);
    expect(sum.netProfit).toBe(sum.revenue - sum.cogs - sum.quickExtra - sum.rent);
    expect(s.state.money).toBe(money - sum.rent);
    expect(sum.moneyAfter).toBe(s.state.money);
    expect(sum.avgStars).toBeGreaterThan(0);
  });

  it('도매 주문: 돈은 바로 나가고 물건은 다음 날 아침 도착', () => {
    const s = new ShopSession(cat);
    s.startDay();
    expect(s.placeOrder({ gpu_px350: 1 }).ok).toBe(false); // 영업 중엔 불가
    s.closeDay();
    const id = cat.byCategory.gpu.find((p) => p.tier === 1)!.id;
    const stock0 = s.stock(id);
    const money0 = s.state.money;
    const r = s.placeOrder({ [id]: 3 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(s.state.money).toBe(money0 - r.total);
    expect(s.stock(id)).toBe(stock0);
    expect(s.placeOrder({ [id]: 1 })).toEqual({ ok: false, reason: 'already' });
    const m = s.startDay();
    expect(m.delivered[id]).toBe(3);
    expect(s.stock(id)).toBe(stock0 + 3);
  });

  it('도매 주문: 해금 안 된 부품·돈 부족은 거절', () => {
    const s = new ShopSession(cat, { money: 10000 });
    s.startDay();
    s.closeDay();
    const t1 = cat.parts.find((p) => p.tier === 1 && p.cost > 10000)!;
    const t3 = cat.parts.find((p) => p.tier === 3)!;
    expect(s.placeOrder({ [t3.id]: 1 })).toEqual({ ok: false, reason: 'locked' });
    expect(s.placeOrder({ [t1.id]: 1 })).toEqual({ ok: false, reason: 'money' });
    expect(s.placeOrder({})).toEqual({ ok: false, reason: 'empty' });
  });

  it('특가 부품은 할인가로 주문된다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    s.closeDay();
    const deal = s.deal!;
    const p = cat.byId.get(deal.partId)!;
    expect(s.orderTotal({ [p.id]: 2 })).toBe(wholesalePrice(p, deal) * 2);
  });

  it('여러 날 돌려도 돈 계산이 맞는다 (현금 흐름 보존)', () => {
    const s = new ShopSession(cat);
    let expected = STARTING_MONEY;
    for (let d = 0; d < 3; d++) {
      s.startDay();
      const quickBefore = s.state.money;
      let revenue = 0;
      let quick = 0;
      while (s.canAcceptCustomer()) {
        const m0 = s.state.money;
        const { result } = serve(s);
        const gained = result.outcome === 'sold' ? result.revenue : 0;
        quick += m0 + gained - s.state.money;
        revenue += gained;
      }
      void quickBefore;
      const sum = s.closeDay();
      expected += revenue - quick - sum.rent;
      expect(s.state.money).toBe(expected);
      const order = s.placeOrder(restockSoldPlan(s.state.today.soldParts, (id) => s.isAvailable(cat.byId.get(id)!)));
      if (order.ok) expected -= order.total;
      expect(s.state.money).toBe(expected);
    }
  });
});
