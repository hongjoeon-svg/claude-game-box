import { describe, expect, it } from 'vitest';
import { ShopSession, Visit, generateRequest, solveCheapest, unlockedFilter, STARTING_MONEY, type Build, type Part } from '../src/core';
import { cat } from './helpers';

function visitFor(archetypeId: string, rep = 60, seed = 3) {
  const req = generateRequest(cat, { seed, reputation: rep, archetypeId });
  const v = new Visit(cat, req, { reputation: rep });
  const sol = solveCheapest(cat, { targets: req.targets, prefs: req.prefs, filter: unlockedFilter(rep), locked: req.locked, existing: req.existing })!;
  return { v, sol: sol.build };
}
const fill = (v: Visit, b: Build) => { for (const p of Object.values(b)) if (p && !v.isLocked((p as Part).category)) v.place(p as Part); };

describe('손님 1명 응대 흐름', () => {
  it('조립 → 전원 → 가격 → 판매', () => {
    const { v, sol } = visitFor('student_gamer');
    expect(v.phase).toBe('assembling');
    fill(v, sol);
    const boot = v.powerOn();
    expect(boot.ok).toBe(true);
    expect(v.phase).toBe('pricing');
    const r = v.offer(v.fairPrice);
    expect(r.kind).toBe('final');
    if (r.kind === 'final') expect(r.result.outcome).toBe('sold');
    expect(v.phase).toBe('done');
  });

  it('부팅 실패하면 조립 단계에 머물고 실패 횟수가 쌓인다', () => {
    const { v, sol } = visitFor('student_gamer');
    fill(v, sol);
    v.remove('psu');
    expect(v.powerOn().ok).toBe(false);
    expect(v.phase).toBe('assembling');
    expect(v.bootFailures).toBe(1);
  });

  it('부품을 바꾸면 이전 부품을 돌려준다', () => {
    const { v } = visitFor('student_gamer');
    const [a, b] = v.shelf('ssd');
    v.place(a);
    const r = v.place(b);
    expect(r.ok && r.replaced?.id).toBe(a.id);
  });

  it('선반에는 해금된 부품만 나온다', () => {
    const req = generateRequest(cat, { seed: 1, reputation: 0, archetypeId: 'student_gamer' });
    const v = new Visit(cat, req, { reputation: 0 });
    expect(v.shelf('gpu').every((p) => p.tier === 1)).toBe(true);
  });

  it('업그레이드 손님: 잠긴 부품은 처음부터 놓여 있고 바꿀 수 없다', () => {
    const { v } = visitFor('upgrade', 50, 2);
    expect(v.build.cpu).toBeDefined();
    const other = cat.byCategory.cpu.find((c) => c.id !== v.build.cpu!.id)!;
    expect(v.place(other)).toEqual({ ok: false, reason: 'locked' });
    expect(v.remove('cpu')).toBeUndefined();
    v.clear();
    expect(v.build.cpu).toBeDefined();
  });

  it('견적 고수: 견적서대로 담으면 부팅 실패', () => {
    const { v } = visitFor('quote_expert');
    v.loadQuote();
    expect(v.powerOn().ok).toBe(false);
  });

  it('검사 없이 가격을 제시할 수 없다', () => {
    const { v } = visitFor('student_gamer');
    expect(() => v.offer(100000)).toThrow();
  });

  it('흥정 손님: 역제안 → 수락하면 그 가격에 판매', () => {
    const { v, sol } = visitFor('cheapskate', 40, 8);
    fill(v, sol);
    v.powerOn();
    const ask = Math.min(v.maxAcceptable, v.fairPrice);
    const r = v.offer(ask);
    expect(r.kind).toBe('counter');
    if (r.kind !== 'counter') return;
    expect(r.price).toBeLessThan(ask);
    const f = v.respond(true);
    expect(f.kind).toBe('final');
    if (f.kind === 'final') expect(f.result.revenue).toBe(r.price * v.request.quantity);
  });

  it('흥정 손님: 끝까지 거절하면 원래 가격으로 평가 (별점 감점)', () => {
    const { v, sol } = visitFor('cheapskate', 40, 8);
    fill(v, sol);
    v.powerOn();
    let r = v.offer(Math.min(v.maxAcceptable, v.fairPrice));
    let guard = 0;
    while (r.kind === 'counter' && guard++ < 5) r = v.respond(false);
    expect(r.kind).toBe('final');
  });
});

describe('가게 세션', () => {
  it('판매하면 돈과 평판이 반영된다', () => {
    const s = new ShopSession(cat);
    s.startDay();
    const v = s.nextVisit('student_gamer');
    const sol =solveCheapest(cat, { targets: v.request.targets, prefs: v.request.prefs, filter: unlockedFilter(0) })!;
    fill(v, sol.build);
    v.powerOn();
    const r = v.offer(v.fairPrice);
    if (r.kind !== 'final') throw new Error();
    s.apply(r.result);
    // 3단계부터: 부품은 미리 사둔 재고이므로 매출 전액이 들어옴
    expect(s.state.money).toBe(STARTING_MONEY + r.result.revenue);
    expect(s.state.reputation).toBe(Math.max(0, r.result.repDelta));
    expect(s.state.served).toBe(1);
  });

  it('손님마다 시드가 바뀐다', () => {
    const s = new ShopSession(cat);
    const a = s.nextVisit().request.seed;
    const b = s.nextVisit().request.seed;
    expect(a).not.toBe(b);
  });

  it('평판은 0 밑으로 내려가지 않는다', () => {
    const s = new ShopSession(cat);
    const v = s.nextVisit('student_gamer');
    v.powerOn(); // 빈 조립대 → 실패
    // 억지로 거절 결과 반영
    s.apply({ outcome: 'refused_price', repDelta: -2, profit: 0 } as never);
    expect(s.state.reputation).toBe(0);
  });
});
