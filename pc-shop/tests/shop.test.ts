import { describe, expect, it } from 'vitest';
import {
  SaveManager, ShopSession, levelDef, memoryStore, parseSave, serializeSave, solveCheapest, unlockedFilter,
  type Part, type Visit,
} from '../src/core';
import { cat } from './helpers';

const night = (init = {}) => {
  const s = new ShopSession(cat, { money: 50_000_000, reputation: 200, ...init });
  s.startDay();
  s.closeDay();
  return s;
};

describe('가게 확장·장비·꾸미기', () => {
  it('확장하면 돈이 나가고 임대료·꾸미기 칸이 늘어난다', () => {
    const s = night();
    const rent1 = s.rent, slots1 = s.level.decorSlots;
    const money = s.state.money;
    expect(s.buyExpansion()).toEqual({ ok: true });
    expect(s.state.shopLevel).toBe(2);
    expect(s.state.money).toBe(money - levelDef(2).cost);
    expect(s.rent).toBeGreaterThan(rent1);
    expect(s.level.decorSlots).toBeGreaterThan(slots1);
    s.buyExpansion(); s.buyExpansion();
    expect(s.buyExpansion()).toEqual({ ok: false, reason: 'max' });
  });

  it('평판·돈이 모자라거나 영업 중이면 못 산다', () => {
    expect(night({ reputation: 0 }).buyExpansion()).toEqual({ ok: false, reason: 'rep' });
    expect(night({ money: 1000 }).buyUpgrade('test_bench')).toEqual({ ok: false, reason: 'money' });
    const s = new ShopSession(cat, { money: 50_000_000 });
    s.startDay();
    expect(s.buyUpgrade('test_bench')).toEqual({ ok: false, reason: 'phase' });
  });

  it('장비 효과: 퀵 할증·도매 할인·알바비', () => {
    const s = night();
    const p = cat.byCategory.gpu[0];
    const q0 = s.quickOrderCost(p, 1), w0 = s.unitWholesale(p), r0 = s.rent;
    s.buyUpgrade('quick_partner');
    s.buyUpgrade('wholesale_vip');
    s.buyUpgrade('assistant');
    expect(s.quickOrderCost(p, 1)).toBeLessThan(q0);
    expect(s.unitWholesale(p)).toBeLessThan(w0);
    expect(s.rent).toBe(r0 + 40000);
    expect(s.buyUpgrade('assistant')).toEqual({ ok: false, reason: 'owned' });
  });

  it('테스트 벤치: 전원 테스트 시간이 줄어든다', () => {
    const a = new ShopSession(cat), b = night();
    b.buyUpgrade('test_bench');
    a.startDay(); b.startDay();
    const ma = a.state.minute, mb = b.state.minute;
    a.recordPowerOn(false); b.recordPowerOn(false);
    expect(a.state.minute - ma).toBe(20);
    expect(b.state.minute - mb).toBe(5);
  });

  it('꾸미기: 칸 수만큼만 놓이고, 분위기가 별점 보너스가 된다', () => {
    const s = night();
    expect(s.starBonus).toBe(0);
    const ids = ['plant', 'poster', 'cat', 'neon', 'chair'];
    for (const id of ids) expect(s.buyDecor(id).ok).toBe(true);
    expect(s.state.placedDecor.length).toBe(s.level.decorSlots);
    expect(s.state.ownedDecor.length).toBe(5);
    expect(s.starBonus).toBeGreaterThan(0);
    const unplaced = ids.find((id) => !s.state.placedDecor.includes(id))!;
    expect(s.toggleDecor(unplaced)).toEqual({ ok: false, reason: 'slots' });
    s.toggleDecor(s.state.placedDecor[0]);
    expect(s.toggleDecor(unplaced)).toEqual({ ok: true });
    expect(s.buyDecor('yongsan_sign').ok).toBe(true); // 유료판은 확장팩 포함
  });

  it('꾸미기 보너스는 판매 별점을 올린다', () => {
    const sell = (decor: string[]) => {
      const s = night();
      for (const d of decor) s.buyDecor(d);
      s.placeOrder({});
      s.startDay();
      const v: Visit = s.nextVisit('student_gamer');
      // 같은 손님으로 비교하기 위해 시드 고정
      return v;
    };
    const base = sell([]);
    const deco = sell(['neon', 'chair', 'figure', 'arcade', 'demo']);
    expect(deco.request.seed).toBe(base.request.seed);
    for (const v of [base, deco]) {
      const sol = solveCheapest(cat, { targets: v.request.targets, prefs: v.request.prefs, filter: unlockedFilter(200) })!;
      for (const p of Object.values(sol.build)) if (p) (v as unknown as { opts: { stock?: unknown } }).opts.stock = undefined, v.place(p as Part);
      v.powerOn();
    }
    const price = Math.round(base.fairPrice * 1.1 / 10000) * 10000;
    const a = base.offer(price), b = deco.offer(price);
    if (a.kind !== 'final' || b.kind !== 'final') throw new Error();
    expect(b.result.stars).toBeGreaterThanOrEqual(a.result.stars);
  });
});

describe('저장', () => {
  it('저장 → 불러오기 하면 상태가 그대로', async () => {
    const s = night();
    s.buyUpgrade('test_bench');
    s.buyDecor('plant');
    const store = memoryStore();
    const mgr = new SaveManager(store);
    expect(await mgr.save(s.state)).toBe(true);
    const loaded = await mgr.load(cat);
    expect(loaded?.state).toEqual(s.state);
  });

  it('망가진 파일·미래 버전은 무시', () => {
    expect(parseSave(cat, '{not json')).toBeNull();
    expect(parseSave(cat, JSON.stringify({ version: 99, state: {} }))).toBeNull();
    expect(parseSave(cat, null)).toBeNull();
  });

  it('없어진 부품·아이템은 버리고 빠진 필드는 기본값', () => {
    const s = new ShopSession(cat);
    const json = serializeSave({ ...s.state, inventory: { gpu_px350: 3, nope: 5 }, upgrades: ['test_bench', 'ghost' as never], ownedDecor: ['plant'], placedDecor: ['plant', 'ghost'] });
    const raw = JSON.parse(json);
    delete raw.state.shopLevel;
    const r = parseSave(cat, JSON.stringify(raw))!;
    expect(r.state.inventory).toEqual({ gpu_px350: 3 });
    expect(r.state.upgrades).toEqual(['test_bench']);
    expect(r.state.placedDecor).toEqual(['plant']);
    expect(r.state.shopLevel).toBe(1);
  });

  it('변경될 때마다 onChange가 불린다 (자동 저장)', () => {
    const s = new ShopSession(cat);
    let n = 0;
    s.onChange = () => n++;
    s.startDay();
    s.closeDay();
    s.placeOrder({ [cat.byCategory.ssd[0].id]: 1 });
    expect(n).toBe(3);
  });
});
