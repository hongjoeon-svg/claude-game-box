// 손님 1명 응대 흐름 (순수 로직). 화면(Phaser)은 이 클래스를 호출만 합니다.
//  입장 → 조립(place/remove) → 전원 검사(powerOn) → 가격 제시(offer) → 흥정 → 판매 결과(finalize)

import type { Catalog } from './catalog';
import { isPartUnlocked } from './catalog';
import type { Entitlements } from './entitlements';
import type { Build, Category, CustomerRequest, Part, PartOf } from './types';
import { checkBuild, type CompatResult } from './compat';
import { computePerf, targetRatio, type PerfReport } from './perf';
import { fairPrice, haggleCounter, newParts, wholesaleCost } from './economy';
import { evaluateSale, type SaleResult } from './satisfaction';
import { createRng, type Rng } from './rng';
import {
  CLEANABLE, REPAIR_TIME, evaluateRepair, repairFairPrice, repairPowerCheck, testPart, type TestResult,
} from './repair';

export type VisitPhase = 'assembling' | 'pricing' | 'haggling' | 'done';

export type PlaceResult =
  | { ok: true; replaced?: Part }
  | { ok: false; reason: 'locked' | 'locked_part' | 'out_of_stock' };

export interface StockShortage {
  part: Part;
  need: number;
  have: number;
}

export type OfferResult =
  | { kind: 'counter'; price: number; round: number }
  | { kind: 'final'; result: SaleResult };

export interface VisitOptions {
  reputation: number;
  entitlements?: Entitlements;
  /** 부품 재고 조회. 없으면 재고 무제한 (테스트·디버그용) */
  stock?: (id: string) => number;
  /** 가게 분위기(꾸미기) 별점 보너스 */
  starBonus?: number;
  /** 수리 테스트 소요 시간 (진단 키트가 있으면 짧아짐) */
  repairTestMinutes?: number;
}

export interface DiagEntry {
  partId: string;
  result: TestResult;
}

export class Visit {
  readonly request: CustomerRequest;
  build: Build;
  phase: VisitPhase = 'assembling';
  /** 전원 버튼을 누른 횟수 (나중에 시간·평판 패널티에 사용) */
  powerOnAttempts = 0;
  bootFailures = 0;
  /** 마지막으로 부팅에 성공한 견적 그대로인지 */
  private verified = false;

  private haggleRound = 0;
  private askedPrice = 0;
  private counterPrice = 0;
  private readonly rng: Rng;
  result?: SaleResult;

  // ── 수리 의뢰 상태 ──
  /** 가게 새 부품으로 교체한 칸 */
  readonly fresh = new Set<Category>();
  /** 청소한 칸 */
  readonly cleaned = new Set<Category>();
  /** 테스터기 결과 (검사한 부품 id 기준 — 교체하면 무효) */
  readonly diag = new Map<Category, DiagEntry>();
  /** 육안 점검을 했는지 */
  inspected = false;
  /** 수리에 쓴 시간(분) — 별점에 반영 */
  repairMinutes = 0;

  constructor(private readonly cat: Catalog, request: CustomerRequest, private readonly opts: VisitOptions) {
    this.request = request;
    this.build = request.existing ? { ...request.existing } : {};
    this.rng = createRng(request.seed ^ 0x5eed);
  }

  get isRepair(): boolean {
    return !!this.request.repair;
  }

  get archetype() {
    return this.cat.archetypesById.get(this.request.archetypeId)!;
  }

  isLocked(c: Category): boolean {
    return this.request.locked?.includes(c) ?? false;
  }

  /** 선반에 보이는 부품: 해금된 것 + 손님이 원래 갖고 있던 것 */
  shelf<C extends Category>(c: C): PartOf<C>[] {
    return (this.cat.byCategory[c] as Part[]).filter(
      (p) => isPartUnlocked(p, this.opts.reputation, this.opts.entitlements) || this.request.existing?.[c]?.id === p.id,
    ) as PartOf<C>[];
  }

  /** 손님이 원래 갖고 있던 부품인지 (수리에선 같은 모델이라도 가게 새 부품은 아님) */
  isExisting(part: Part): boolean {
    if (this.isRepair) return false;
    return this.request.existing?.[part.category]?.id === part.id;
  }

  /** 가게 재고 (손님 부품은 무한, 재고 시스템 없으면 무한) */
  stockOf(part: Part): number {
    if (this.isExisting(part) || !this.opts.stock) return Infinity;
    return this.opts.stock(part.id);
  }

  /** 가게가 새로 넣는 부품 (재고 차감·원가 계산 대상) */
  newParts(): Part[] {
    if (this.isRepair) return [...this.fresh].map((c) => this.build[c]).filter(Boolean) as Part[];
    return newParts(this.build, this.request);
  }

  place(part: Part): PlaceResult {
    this.assertPhase('assembling');
    if (this.isLocked(part.category)) return { ok: false, reason: 'locked' };
    if (this.stockOf(part) < 1) return { ok: false, reason: 'out_of_stock' };
    const replaced = this.build[part.category];
    (this.build as Record<string, Part>)[part.category] = part;
    if (this.isRepair) {
      this.fresh.add(part.category);
      this.diag.delete(part.category);
    }
    this.verified = false;
    return { ok: true, replaced: replaced && replaced.id !== part.id ? replaced : undefined };
  }

  // ── 수리 전용 ──

  /** 손님 원래 부품으로 되돌리기 */
  restore(c: Category): void {
    this.assertPhase('assembling');
    const orig = this.request.existing?.[c];
    if (!this.isRepair || !orig) return;
    (this.build as Record<string, Part>)[c] = orig;
    this.fresh.delete(c);
    this.diag.delete(c);
    this.verified = false;
  }

  /** 육안 점검 → 보이는 것들. 처음 한 번만 시간이 듦 */
  inspect(): { observations: string[]; minutes: number } {
    const minutes = this.inspected ? 0 : REPAIR_TIME.inspect;
    this.inspected = true;
    this.repairMinutes += minutes;
    const obs = this.request.repair?.observations ?? [];
    return { observations: obs.length ? obs : ['겉으로 봐선 특별한 이상이 없어요'], minutes };
  }

  /** 테스터기로 부품 검사 */
  test(c: Category): { result: TestResult; minutes: number } {
    this.assertPhase('assembling');
    const result = testPart(this.request, this.build, c, this);
    const minutes = result === 'untestable' ? 0 : this.opts.repairTestMinutes ?? REPAIR_TIME.test;
    this.repairMinutes += minutes;
    const part = this.build[c];
    if (part && result !== 'untestable') this.diag.set(c, { partId: part.id, result });
    return { result, minutes };
  }

  canClean(c: Category): boolean {
    return this.isRepair && CLEANABLE.includes(c) && !!this.build[c] && !this.cleaned.has(c) && !this.fresh.has(c);
  }

  /** 청소·써멀 재도포 */
  clean(c: Category): number {
    this.assertPhase('assembling');
    if (!this.canClean(c)) return 0;
    this.cleaned.add(c);
    if (this.diag.get(c)?.result === 'dirty') this.diag.delete(c);
    this.repairMinutes += REPAIR_TIME.clean;
    this.verified = false;
    return REPAIR_TIME.clean;
  }

  remove(c: Category): Part | undefined {
    this.assertPhase('assembling');
    if (this.isLocked(c)) return undefined;
    if (this.isRepair) { this.restore(c); return undefined; }
    const p = this.build[c];
    delete this.build[c];
    this.verified = false;
    return p;
  }

  clear(): void {
    this.assertPhase('assembling');
    this.build = this.request.existing ? { ...this.request.existing } : {};
    this.fresh.clear();
    this.diag.clear();
    this.verified = false;
  }

  /** 견적 고수 손님: 가져온 견적서대로 담기 */
  loadQuote(): void {
    this.assertPhase('assembling');
    if (!this.request.quote) return;
    this.clear();
    for (const id of this.request.quote.partIds) {
      const p = this.cat.byId.get(id);
      if (p) (this.build as Record<string, Part>)[p.category] = p;
    }
  }

  /** 실시간 미리보기 (부팅 여부와 무관한 수치) */
  preview(): { compat: CompatResult; perf: PerfReport; ratios: number[]; fair: number; cost: number } {
    const compat = checkBuild(this.build);
    const perf = computePerf(this.build, this.cat.games);
    return {
      compat,
      perf,
      ratios: this.request.targets.map((t) => targetRatio(t, perf, this.cat.gamesById)),
      fair: this.fairPrice,
      cost: this.unitCost,
    };
  }

  /** 전원 ON. 성공하면 가격 책정 단계로 */
  powerOn(): CompatResult {
    this.assertPhase('assembling');
    this.powerOnAttempts++;
    if (this.isRepair) this.repairMinutes += 10;
    const r = this.isRepair ? repairPowerCheck(this.request, this.build, this) : checkBuild(this.build);
    if (r.ok) {
      this.verified = true;
      this.phase = 'pricing';
    } else {
      this.bootFailures++;
    }
    return r;
  }

  /** 가격 단계에서 조립대로 돌아가기 */
  backToAssembly(): void {
    this.assertPhase('pricing');
    this.phase = 'assembling';
  }

  get fairPrice(): number {
    if (this.isRepair) return repairFairPrice(this.newParts(), this.cleaned.size);
    return fairPrice(this.build, this.request);
  }
  get unitCost(): number {
    if (this.isRepair) return this.newParts().reduce((s, p) => s + p.cost, 0);
    return wholesaleCost(this.build, this.request);
  }
  get maxAcceptable(): number {
    return Math.floor(this.request.budget * (1 + this.request.budgetFlex));
  }

  /** 주문 대수만큼 재고가 모자란 부품 */
  stockShortage(): StockShortage[] {
    const need = this.request.quantity;
    return this.newParts()
      .map((part) => ({ part, need, have: this.stockOf(part) }))
      .filter((s) => s.have < s.need);
  }

  /** 판매가 제시. 흥정하는 손님이면 역제안이 올 수 있음 */
  offer(price: number): OfferResult {
    this.assertPhase('pricing');
    if (!this.verified) throw new Error('부팅 검사를 통과하지 않은 견적');
    if (this.stockShortage().length) throw new Error('재고 부족');
    this.askedPrice = price;
    const h = this.archetype.haggle;
    // 예산을 크게 넘으면 흥정 없이 바로 판정 (거절)
    if (h.rounds > 0 && price <= this.maxAcceptable * 1.15) {
      const counter = haggleCounter(h, price, this.haggleRound, this.rng.next);
      if (counter !== null && counter < price) {
        this.counterPrice = counter;
        this.phase = 'haggling';
        return { kind: 'counter', price: counter, round: this.haggleRound };
      }
    }
    return { kind: 'final', result: this.finalize(price) };
  }

  /** 손님 역제안에 답하기 */
  respond(accept: boolean): OfferResult {
    this.assertPhase('haggling');
    if (accept) return { kind: 'final', result: this.finalize(this.counterPrice, 'accepted') };
    this.haggleRound++;
    const h = this.archetype.haggle;
    if (this.haggleRound < h.rounds) {
      // 한 번 더 조름 (첫 제안보다는 덜 깎음)
      const counter = Math.max(this.counterPrice, haggleCounter({ ...h, discount: [h.discount[0] * 0.5, h.discount[1] * 0.5] }, this.askedPrice, this.haggleRound, this.rng.next) ?? this.askedPrice);
      if (counter < this.askedPrice) {
        this.counterPrice = counter;
        return { kind: 'counter', price: counter, round: this.haggleRound };
      }
    }
    return { kind: 'final', result: this.finalize(this.askedPrice, 'refused') };
  }

  private finalize(price: number, haggle?: 'accepted' | 'refused'): SaleResult {
    this.phase = 'done';
    if (this.isRepair) {
      this.result = evaluateRepair(this.cat, {
        request: this.request, build: this.build, price, state: this, newParts: this.newParts(),
        minutes: this.repairMinutes, starBonus: this.opts.starBonus,
      });
      return this.result;
    }
    this.result = evaluateSale(this.cat, { request: this.request, build: this.build, price, haggle, starBonus: this.opts.starBonus });
    return this.result;
  }

  private assertPhase(p: VisitPhase) {
    if (this.phase !== p) throw new Error(`잘못된 단계: ${this.phase} (기대: ${p})`);
  }
}
