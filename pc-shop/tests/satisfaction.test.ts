import { describe, expect, it } from 'vitest';
import {
  ASSEMBLY_FEE,
  evaluateSale, fairPrice, generateRequest, solveCheapest, unlockedFilter, whiteRatio,
  type Build, type CustomerRequest,
} from '../src/core';
import { b, cat } from './helpers';

function setup(archetypeId: string, rep = 60, seed = 5) {
  const request = generateRequest(cat, { seed, reputation: rep, archetypeId });
  const sol = solveCheapest(cat, { targets: request.targets, prefs: request.prefs, filter: unlockedFilter(rep), locked: request.locked, existing: request.existing })!;
  return { request, build: sol.build, fair: fairPrice(sol.build, request) };
}

/** 시험용 요청을 직접 만듦 */
function manualRequest(over: Partial<CustomerRequest>): CustomerRequest {
  return {
    archetypeId: 'student_gamer', seed: 0, quantity: 1, budget: 2_000_000, budgetFlex: 0.05,
    targets: [{ kind: 'game', gameId: 'royale', minGrade: 2 }], prefs: {}, lines: [], referenceCost: 0, ...over,
  };
}

const GAMER = ['cpu_voltro_v5_240f', 'mobo_cube_v17m4', 'ram_d4_16', 'gpu_px460', 'ssd_nv_500', 'psu_600b', 'case_mid_b'];

describe('판매 평가', () => {
  it('최저가 정답을 적정가에 팔면 팔리고 별점이 높다', () => {
    const { request, build, fair } = setup('student_gamer');
    const r = evaluateSale(cat, { request, build, price: fair });
    expect(r.outcome).toBe('sold');
    expect(r.stars).toBeGreaterThanOrEqual(4.5);
    expect(r.profit).toBe(fair - r.unitCost);
    expect(r.repDelta).toBeGreaterThan(0);
  });

  it('부팅 실패면 판매 불가, 평판 하락', () => {
    const { request, build, fair } = setup('student_gamer');
    const r = evaluateSale(cat, { request, build: { ...build, psu: undefined }, price: fair });
    expect(r.outcome).toBe('boot_fail');
    expect(r.profit).toBe(0);
    expect(r.repDelta).toBeLessThan(0);
  });

  it('예산 + 허용범위를 넘기면 거절', () => {
    const { request, build } = setup('student_gamer');
    const r = evaluateSale(cat, { request, build, price: Math.ceil(request.budget * (1 + request.budgetFlex)) + 10000 });
    expect(r.outcome).toBe('refused_price');
  });

  it('예산을 살짝 넘기면 팔리긴 하지만 감점', () => {
    const req = manualRequest({ budget: 1_000_000, budgetFlex: 0.1 });
    const build = b(...GAMER);
    const under = evaluateSale(cat, { request: req, build, price: 1_000_000 });
    const over = evaluateSale(cat, { request: req, build, price: 1_050_000 });
    expect(over.outcome).toBe('sold');
    expect(over.priceFit).toBeLessThan(under.priceFit * 0.8);
  });

  it('비싸게 받을수록 별점은 내려가고 이익은 오른다', () => {
    const req = manualRequest({});
    const build = b(...GAMER);
    const fair = fairPrice(build);
    const results = [1, 1.05, 1.1, 1.2].map((k) => evaluateSale(cat, { request: req, build, price: Math.round(fair * k) }));
    for (let i = 1; i < results.length; i++) {
      expect(results[i].score).toBeLessThan(results[i - 1].score);
      if (results[i].outcome === 'sold') expect(results[i].profit).toBeGreaterThan(results[i - 1].profit);
    }
  });

  it('부자는 바가지에 관대하고, 깎는 손님은 민감하다', () => {
    const build = b(...GAMER);
    const price = Math.round(fairPrice(build) * 1.2);
    const rich = evaluateSale(cat, { request: manualRequest({ archetypeId: 'rich' }), build, price });
    const cheap = evaluateSale(cat, { request: manualRequest({ archetypeId: 'cheapskate' }), build, price });
    expect(rich.priceFit).toBeGreaterThan(cheap.priceFit);
    expect(rich.stars).toBeGreaterThan(cheap.stars);
  });

  it('성능이 목표의 70% 미만이면 거절', () => {
    const req = manualRequest({ targets: [{ kind: 'game', gameId: 'cyber', minGrade: 4 }] });
    const r = evaluateSale(cat, { request: req, build: b(...GAMER), price: 800000 });
    expect(r.outcome).toBe('refused_perf');
  });

  it('오버스펙 보너스에는 상한이 있다', () => {
    const req = manualRequest({ targets: [{ kind: 'game', gameId: 'maple', minGrade: 1 }] });
    const r = evaluateSale(cat, { request: req, build: b(...GAMER), price: fairPrice(b(...GAMER)) });
    expect(r.perfFit).toBeLessThanOrEqual(1.1);
  });

  it('화이트 손님: 화이트 견적이 블랙 견적보다 별점이 높다', () => {
    const req = manualRequest({ archetypeId: 'white_office_worker', prefs: { white: true } });
    const black = b(...GAMER);
    const white: Build = { ...black, ...b('case_mid_w', 'gpu_px460_w', 'ram_d4_16_w') };
    expect(whiteRatio(white)).toBeGreaterThan(0.7);
    expect(whiteRatio(black)).toBe(0);
    const rb = evaluateSale(cat, { request: req, build: black, price: fairPrice(black) });
    const rw = evaluateSale(cat, { request: req, build: white, price: fairPrice(white) });
    expect(rw.stars).toBeGreaterThan(rb.stars);
    expect(rb.feedback.some((f) => f.text.includes('화이트'))).toBe(true);
  });

  it('조용한 PC 원하는 손님: 기본 쿨러는 감점', () => {
    const req = manualRequest({ prefs: { quiet: true } });
    const stock = b(...GAMER);
    const quiet: Build = { ...stock, ...b('cooler_air_white') };
    const r1 = evaluateSale(cat, { request: req, build: stock, price: fairPrice(stock) });
    const r2 = evaluateSale(cat, { request: req, build: quiet, price: fairPrice(quiet) });
    expect(r2.prefFit).toBeGreaterThan(r1.prefFit);
  });

  it('경고(파워 빠듯)가 있으면 감점', () => {
    const req = manualRequest({});
    // V5-240F(65W) + AR-770(245W) + 60W = 370W
    const safe: Build = { ...b(...GAMER), ...b('gpu_ar770', 'psu_600b') }; // 62%
    const tight: Build = { ...safe, ...b('psu_400') };                      // 93%
    const r1 = evaluateSale(cat, { request: req, build: safe, price: 1_000_000 });
    const r2 = evaluateSale(cat, { request: req, build: tight, price: 1_000_000 });
    expect(r2.compat.issues.some((i) => i.code === 'PSU_TIGHT')).toBe(true);
    expect(r2.score).toBeLessThan(r1.score);
  });

  it('대량 주문은 이익이 수량만큼 곱해진다', () => {
    const { request, build, fair } = setup('office_bulk', 30, 11);
    expect(request.quantity).toBeGreaterThan(1);
    const r = evaluateSale(cat, { request, build, price: fair });
    expect(r.profit).toBe((fair - r.unitCost) * request.quantity);
  });

  it('업그레이드: 잠긴 부품을 바꾸면 무효', () => {
    const { request, build, fair } = setup('upgrade', 50, 2);
    const changed: Build = { ...build, ram: cat.byCategory.ram.find((r) => r.id !== build.ram!.id && r.ramType === build.ram!.ramType)! };
    expect(evaluateSale(cat, { request, build: changed, price: fair }).outcome).toBe('invalid_locked');
  });

  it('업그레이드: 새로 넣은 부품 값만 받는다', () => {
    const { request, build } = setup('upgrade', 50, 2);
    const fair = fairPrice(build, request);
    const expected = (build.gpu?.msrp ?? 0) + (build.psu?.id !== request.existing?.psu?.id ? build.psu!.msrp : 0) + ASSEMBLY_FEE;
    expect(fair).toBe(expected);
  });

  it('견적 고수: 오류를 고쳐주면 보너스, 견적을 무시하면 감점', () => {
    const { request, build, fair } = setup('quote_expert', 60, 4);
    const q = request.quote!;
    const quoteBuild = Object.fromEntries(q.partIds.map((id) => { const p = cat.byId.get(id)!; return [p.category, p]; })) as Build;
    // 견적대로 하되 오류 부품만 정답 부품으로 교체
    const fixed: Build = { ...quoteBuild, [q.flawedCategory]: build[q.flawedCategory] };
    const r = evaluateSale(cat, { request, build: fixed, price: fairPrice(fixed) });
    expect(r.compat.ok).toBe(true);
    expect(r.quoteFixed).toBe(true);
    expect(r.feedback.some((f) => f.text.includes('잡아주셔서'))).toBe(true);
    // 견적 그대로 → 부팅 실패
    expect(evaluateSale(cat, { request, build: quoteBuild, price: fair }).outcome).toBe('boot_fail');
  });

  it('흥정을 받아주면 별점 +0.5, 거절하면 -0.5', () => {
    const req = manualRequest({ archetypeId: 'cheapskate' });
    const build = b(...GAMER);
    const price = Math.round(fairPrice(build) * 1.05);
    const none = evaluateSale(cat, { request: req, build, price });
    const acc = evaluateSale(cat, { request: req, build, price, haggle: 'accepted' });
    const ref = evaluateSale(cat, { request: req, build, price, haggle: 'refused' });
    expect(acc.stars).toBe(Math.min(5, none.stars + 0.5));
    expect(ref.stars).toBe(none.stars - 0.5);
  });

  it('피드백 문장이 항상 하나 이상 나온다 (말풍선용)', () => {
    const { request, build, fair } = setup('streamer', 60, 9);
    expect(evaluateSale(cat, { request, build, price: fair }).feedback.length).toBeGreaterThan(0);
  });
});
