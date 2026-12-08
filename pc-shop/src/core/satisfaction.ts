// 판매 평가: 조립 결과 + 판매가 → 구매 여부, 별점, 이익, 평판
import type { Catalog } from './catalog';
import type { Build, Category, CustomerRequest, Part } from './types';
import { checkBuild, type CompatResult } from './compat';
import { computePerf, targetRatio, type PerfReport } from './perf';
import { fairPrice, reputationDelta, wholesaleCost, type SaleOutcome } from './economy';
import { isSmallCase } from './solver';

/** 목표의 이 비율에도 못 미치면 바로 거절 */
export const PERF_REFUSE_RATIO = 0.7;
/** 이 별점 미만이면 구매 거절 */
export const REFUSE_STARS = 2;
/** 경고(파워 빠듯/통풍 부족) 1개당 총점 배율 */
export const WARNING_PENALTY = 0.92;
/** 흥정을 받아줬을 때 별점 보너스가 붙는 최대 가격 (적정가 대비) */
export const HAGGLE_BONUS_MAX_RATIO = 1.05;
/** 적정가보다 비쌀 때 가격 만족도가 떨어지는 기울기 */
export const OVERPRICE_SLOPE = 2.2;

export interface Feedback { text: string; positive: boolean }

export interface SaleInput {
  request: CustomerRequest;
  build: Build;
  /** 대당 판매가 */
  price: number;
  /** 흥정 결과 (해당 시) */
  haggle?: 'accepted' | 'refused';
  /** 가게 분위기 보너스 (별점에 더함, 반올림 전) */
  starBonus?: number;
}

export interface SaleResult {
  outcome: SaleOutcome;
  stars: number;
  /** 0~1.1 */
  score: number;
  perfFit: number;
  priceFit: number;
  prefFit: number;
  feedback: Feedback[];
  compat: CompatResult;
  perf: PerfReport;
  fairPrice: number;
  /** 대당 원가 */
  unitCost: number;
  /** 총 이익 (수량 반영). 판매 안 되면 0 */
  profit: number;
  revenue: number;
  repDelta: number;
  quoteFixed?: boolean;
}

export function evaluateSale(cat: Catalog, input: SaleInput): SaleResult {
  const { request: req, build, price } = input;
  const arch = cat.archetypesById.get(req.archetypeId);
  if (!arch) throw new Error(`손님 유형 없음: ${req.archetypeId}`);

  const compat = checkBuild(build);
  const perf = computePerf(build, cat.games);
  const fair = fairPrice(build, req);
  const unitCost = wholesaleCost(build, req);
  const feedback: Feedback[] = [];
  const base = { compat, perf, fairPrice: fair, unitCost, feedback };
  const fail = (outcome: SaleOutcome, stars = 0): SaleResult => ({
    ...base, outcome, stars, score: 0, perfFit: 0, priceFit: 0, prefFit: 0,
    profit: 0, revenue: 0, repDelta: reputationDelta(outcome, stars, req.quantity),
  });

  // ── 0. 교체 불가 부품을 건드렸는지 ──
  for (const c of req.locked ?? []) {
    if (req.existing?.[c]?.id !== build[c]?.id) {
      feedback.push({ text: '어… 그건 바꿔달라고 한 적 없는데요?', positive: false });
      return fail('invalid_locked');
    }
  }

  // ── 1. 부팅 ──
  if (!compat.ok) {
    feedback.push({ text: '전원을 눌렀는데… 안 켜지는데요?', positive: false });
    return fail('boot_fail');
  }

  // ── 2. 성능 ──
  const ratios = req.targets.map((t) => targetRatio(t, perf, cat.gamesById));
  const fits = ratios.map((r) => (r >= 1 ? 1 + Math.min(0.1, (r - 1) * 0.25) : r * r));
  const perfFit = fits.length ? 0.6 * Math.min(...fits) + 0.4 * avg(fits) : 1;
  const worst = ratios.length ? Math.min(...ratios) : 1;
  if (worst < PERF_REFUSE_RATIO) {
    feedback.push({ text: '이걸로는 제가 하려는 게 안 돌아가잖아요', positive: false });
    return fail('refused_perf');
  }
  if (worst < 1) feedback.push({ text: '음… 생각보다 좀 버벅이네요', positive: false });
  else if (Math.min(...ratios) >= 1.25) feedback.push({ text: '와, 엄청 잘 돌아가네요!', positive: true });
  else feedback.push({ text: '원하던 대로 잘 돌아가요', positive: true });

  // ── 3. 가격 ──
  const maxPrice = req.budget * (1 + req.budgetFlex);
  if (price > maxPrice) {
    feedback.push({ text: '예산을 너무 넘어요. 다음에 올게요', positive: false });
    return fail('refused_price');
  }
  const r = price / fair;
  const sens = arch.priceSensitivity;
  let priceFit = r <= 1
    ? Math.min(1.1, 1 + (1 - r) * (0.5 + sens))
    : Math.max(0, 1 - (r - 1) * (1 + 3 * sens) * OVERPRICE_SLOPE);
  if (price > req.budget) {
    priceFit *= 0.7;
    feedback.push({ text: '예산을 살짝 넘긴 했네요…', positive: false });
  }
  if (r <= 0.97) feedback.push({ text: '이 가격이면 완전 혜자네요', positive: true });
  else if (priceFit < 0.5) feedback.push({ text: '좀 비싼 것 같은데…', positive: false });

  // ── 4. 취향 ──
  const prefFactors: number[] = [];
  const p = req.prefs;
  if (p.white) {
    const ratio = whiteRatio(build);
    prefFactors.push(0.3 + 0.7 * ratio);
    feedback.push(ratio >= 0.8
      ? { text: '화이트 감성 완벽해요!', positive: true }
      : { text: ratio >= 0.4 ? '화이트가 좀 섞여 있긴 한데…' : '화이트로 해달라고 했는데요…', positive: false });
  }
  if (p.rgb) {
    const lit = (Object.values(build) as (Part | undefined)[]).some((x) => x?.rgb);
    prefFactors.push(lit ? 1 : 0.6);
    if (!lit) feedback.push({ text: '불빛이 하나도 없네요…', positive: false });
  }
  if (p.small) {
    const c = build.case;
    const f = !c ? 0.3 : c.forms.length === 1 && c.forms[0] === 'ITX' ? 1.05 : isSmallCase(c) ? 1 : 0.3;
    prefFactors.push(f);
    if (f < 1) feedback.push({ text: '생각보다 너무 크네요', positive: false });
    else if (f > 1) feedback.push({ text: '와 진짜 작다! 귀여워요', positive: true });
  }
  if (p.quiet) {
    const f = compat.noise <= 2 ? 1 : compat.noise === 3 ? 0.75 : 0.45;
    prefFactors.push(f);
    if (f < 1) feedback.push({ text: '팬 소리가 좀 크네요', positive: false });
  }
  let quoteFixed: boolean | undefined;
  if (req.quote) {
    const q = req.quote;
    const good = q.partIds.filter((id) => id !== q.flawedPartId);
    const used = new Set((Object.values(build) as (Part | undefined)[]).filter(Boolean).map((x) => x!.id));
    const matched = good.filter((id) => used.has(id)).length / Math.max(1, good.length);
    prefFactors.push(0.4 + 0.6 * matched);
    quoteFixed = build[q.flawedCategory]?.id !== q.flawedPartId;
    if (quoteFixed) feedback.push({ text: '헉, 견적에 문제가 있었군요. 잡아주셔서 감사해요!', positive: true });
    if (matched < 0.8) feedback.push({ text: '제 견적이랑 많이 다른데요?', positive: false });
  }
  const prefFit = prefFactors.reduce((a, b) => a * b, 1);

  // ── 5. 종합 ──
  const w = arch.weights;
  let score = (w.perf * perfFit + w.price * priceFit + w.pref * prefFit) / (w.perf + w.price + w.pref);
  const warnings = compat.issues.filter((i) => i.severity === 'warning');
  score *= Math.pow(WARNING_PENALTY, warnings.length);
  if (warnings.some((i) => i.code === 'PSU_TIGHT')) feedback.push({ text: '파워가 좀 불안하다던데 괜찮겠죠?', positive: false });
  if (warnings.some((i) => i.code === 'THERMAL_CASE')) feedback.push({ text: '본체가 좀 뜨끈하네요', positive: false });

  let stars = roundHalf(clamp(score * 5 + (input.starBonus ?? 0), 0.5, 5));
  if (quoteFixed) stars += 0.5;
  // 깎아준 가격이 여전히 비싸면 생색 효과 없음
  if (input.haggle === 'accepted' && r <= HAGGLE_BONUS_MAX_RATIO) stars += 0.5;
  if (input.haggle === 'refused') stars -= 0.5;
  stars = clamp(stars, 0.5, 5);

  if (stars < REFUSE_STARS) {
    feedback.push({ text: '음… 생각 좀 해보고 올게요', positive: false });
    return { ...fail('refused_unhappy', stars), score, perfFit, priceFit, prefFit, quoteFixed };
  }

  const revenue = price * req.quantity;
  return {
    ...base,
    outcome: 'sold',
    stars,
    score,
    perfFit,
    priceFit,
    prefFit,
    profit: (price - unitCost) * req.quantity,
    revenue,
    repDelta: reputationDelta('sold', stars, req.quantity),
    quoteFixed,
  };
}

/** 밖에서 보이는 부품의 화이트 비율 (가중치: 케이스 > 그래픽 > 쿨러 > 램) */
export function whiteRatio(b: Build): number {
  const weights: [Category, number][] = [['case', 0.4], ['gpu', 0.25], ['cooler', 0.2], ['ram', 0.15]];
  let sum = 0, total = 0;
  for (const [c, w] of weights) {
    const part = b[c];
    if (c === 'gpu' && !part) continue; // 내장그래픽이면 안 보임
    total += w;
    if (part?.color === 'white') sum += w;
    else if (part?.color === 'silver') sum += w * 0.5;
    // 기본 쿨러(없음)는 검정으로 취급
  }
  return total ? sum / total : 0;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const roundHalf = (x: number) => Math.round(x * 2) / 2;
