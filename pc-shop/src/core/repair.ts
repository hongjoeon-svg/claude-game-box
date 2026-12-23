// 수리 의뢰: 고장 난 PC + 증상 → 진단(육안 점검·테스터·교체) → 수리 → 수리비
import type { Catalog } from './catalog';
import type { Archetype, BootFail, Build, Category, CustomerRequest, Fault, Part, Symptom, Target } from './types';
import type { Rng } from './rng';
import { solveCheapest } from './solver';
import { checkBuild, type CompatResult } from './compat';
import { computePerf } from './perf';
import { ceilTo, reputationDelta } from './economy';
import { fill, formatWon } from './text';
import type { Feedback, SaleResult } from './satisfaction';

/** 진단비 */
export const REPAIR_DIAG_FEE = 20000;
/** 부품 1개 교체 공임 */
export const REPAIR_SWAP_FEE = 10000;
/** 청소·써멀 재도포 1회 */
export const REPAIR_CLEAN_FEE = 15000;
/** 이 시간(분)까지는 "빨리 고쳤다" */
export const REPAIR_QUICK_MINUTES = 35;

export const REPAIR_TIME = { inspect: 5, test: 10, clean: 15 };

/** 테스터기로 직접 확인할 수 있는 부품 */
export const TESTABLE: readonly Category[] = ['psu', 'ram', 'gpu', 'ssd', 'cooler'];
/** 청소할 수 있는 부품 */
export const CLEANABLE: readonly Category[] = ['cooler', 'case'];

export const SYMPTOM_BOOT_FAIL: Record<Symptom, BootFail> = {
  no_power: 'no_power',
  no_display: 'no_post',
  no_boot: 'no_boot_device',
  shutdown: 'thermal_shutdown',
};

export const SYMPTOM_LABEL: Record<Symptom, string> = {
  no_power: '전원 안 켜짐',
  no_display: '화면 안 나옴',
  no_boot: '부팅 장치 없음',
  shutdown: '켜졌다 꺼짐',
};

const SYMPTOM_LINES: Record<Symptom, string[]> = {
  no_power: ['전원 버튼을 눌러도 아무 반응이 없어요', '어제까진 멀쩡했는데 오늘 아예 안 켜져요'],
  no_display: ['팬은 도는데 화면이 안 나와요', '켜지긴 하는데 모니터에 \'신호 없음\'만 떠요'],
  no_boot: ['\'부팅 장치를 찾을 수 없습니다\'라고 떠요', '윈도우 로고 전에 검은 화면에 영어만 떠요'],
  shutdown: ['켜지긴 하는데 게임하면 몇 분 만에 꺼져요', '본체가 뜨끈하더니 갑자기 꺼져버려요'],
};

/** 수리 후에도 고장이 남아 있을 때 전원 테스트 메시지 (원인은 숨김) */
export const SYMPTOM_STILL: Record<Symptom, string> = {
  no_power: '여전히 전원이 안 들어와요',
  no_display: '팬은 도는데 아직도 화면이 안 나와요',
  no_boot: '아직도 부팅 장치를 못 찾아요',
  shutdown: '잠깐 켜지더니 또 꺼졌어요',
};

const RED_HERRINGS = [
  '케이스 옆판에 스티커가 잔뜩 붙어 있어요',
  '선 정리가 엉망이에요 (작동엔 상관없어 보여요)',
  '안 쓰는 SATA 케이블이 하나 남아 있어요',
  '전면 USB 포트 하나가 살짝 헐거워요',
  '케이스 발 하나가 떨어져 있어요',
];

interface FaultTemplate {
  category: Category;
  kind: 'dead' | 'dust';
  symptom: Symptom;
  weight: number;
  /** 육안 점검으로 보이는 단서와 보일 확률 */
  clue?: [string, number];
  /** 이 평판 이상에서만 등장 (어려운 고장) */
  minRep?: number;
}

const FAULTS: FaultTemplate[] = [
  { category: 'psu', kind: 'dead', symptom: 'no_power', weight: 3, clue: ['파워 쪽에서 살짝 탄 냄새가 나요', 0.6] },
  { category: 'ram', kind: 'dead', symptom: 'no_display', weight: 3 },
  { category: 'gpu', kind: 'dead', symptom: 'no_display', weight: 2, clue: ['그래픽카드 팬 하나가 덜덜거려요', 0.4] },
  { category: 'ssd', kind: 'dead', symptom: 'no_boot', weight: 3 },
  { category: 'cooler', kind: 'dust', symptom: 'shutdown', weight: 3, clue: ['CPU 쿨러 방열판에 먼지가 수북해요', 1] },
  { category: 'case', kind: 'dust', symptom: 'shutdown', weight: 2, clue: ['케이스 필터가 먼지로 꽉 막혀 있어요', 1] },
  { category: 'cooler', kind: 'dead', symptom: 'shutdown', weight: 2, clue: ['CPU 쿨러 팬이 안 돌아요', 0.7] },
  { category: 'mobo', kind: 'dead', symptom: 'no_display', weight: 2, clue: ['메인보드 콘덴서 하나가 볼록하게 부풀어 있어요', 0.6], minRep: 30 },
  { category: 'psu', kind: 'dead', symptom: 'shutdown', weight: 1, clue: ['파워 팬에서 끼익 소리가 나요', 0.5], minRep: 30 },
];

export interface RepairGenOptions {
  arch: Archetype;
  rng: Rng;
  filter: (p: Part) => boolean;
  level: number;
  reputation: number;
  seed: number;
  /** 진단 키트: 단서가 보일 확률 증가 */
  clueBonus?: number;
}

const GAME_POOL = ['rift', 'royale', 'kickoff', 'maple', 'spike'];

export function generateRepairRequest(cat: Catalog, o: RepairGenOptions): CustomerRequest {
  const { arch, rng, filter, level } = o;
  // 손님 PC: 해금된 부품으로 만든 평범한 게이밍/사무용 PC
  const target: Target = { kind: 'game', gameId: rng.pick(GAME_POOL), minGrade: (1 + Math.round(level * 2)) as 1 | 2 | 3 };
  const sol = solveCheapest(cat, { targets: [target], filter }) ?? solveCheapest(cat, { targets: [], filter });
  if (!sol) throw new Error('수리용 PC 생성 실패');
  const build: Build = { ...sol.build };
  // 쿨러가 없으면 기본 쿨러 대신 저가 공랭을 달아둠 (쿨러 고장 문제를 내기 위해 절반 확률)
  if (!build.cooler && rng.chance(0.5)) {
    const cooler = cat.byCategory.cooler.find((c) => filter(c) && checkBuild({ ...build, cooler: c }).ok);
    if (cooler) build.cooler = cooler;
  }

  // 고장 고르기
  const [f0, f1] = arch.repair?.faults ?? [1, 1];
  const count = rng.int(f0, f1);
  const faults: Fault[] = [];
  const used = new Set<Category>();
  for (let i = 0; i < count; i++) {
    const pool = FAULTS.filter((f) => build[f.category] && !used.has(f.category) && (f.minRep ?? 0) <= o.reputation
      // 두 번째 고장은 첫 번째와 다른 증상으로 (진단 가능하게)
      && !faults.some((x) => x.symptom === f.symptom));
    if (!pool.length) break;
    const total = pool.reduce((s, f) => s + f.weight, 0);
    let r = rng.next() * total;
    const pick = pool.find((f) => (r -= f.weight) < 0) ?? pool[pool.length - 1];
    used.add(pick.category);
    faults.push({ category: pick.category, kind: pick.kind, partId: build[pick.category]!.id, symptom: pick.symptom });
  }

  // 육안 점검 결과
  const observations: string[] = [];
  for (const f of faults) {
    const t = FAULTS.find((x) => x.category === f.category && x.kind === f.kind && x.symptom === f.symptom)!;
    if (t.clue && rng.chance(Math.min(1, t.clue[1] + (o.clueBonus ?? 0)))) observations.push(t.clue[0]);
  }
  for (const h of rng.shuffle(RED_HERRINGS).slice(0, rng.int(1, 2))) observations.push(h);
  rng.shuffle(observations);

  // 예상 수리비 = 진단비 + 같은 부품으로 교체 + 공임 (손님이 생각하는 적정선)
  const referenceCost = expectedRepairCost(faults, cat);
  const slack = arch.slack[0] + (arch.slack[1] - arch.slack[0]) * level;
  const budget = ceilTo(referenceCost * slack * rng.range(0.98, 1.05), 10000);
  const symptoms = faults.map((f) => f.symptom);

  const req: CustomerRequest = {
    archetypeId: arch.id,
    seed: o.seed,
    quantity: 1,
    budget,
    budgetFlex: arch.budgetFlex,
    targets: [],
    prefs: {},
    existing: build,
    repair: { faults, symptoms, observations },
    lines: [],
    referenceCost,
  };
  const lines = [rng.pick(arch.lines.intro)];
  for (const s of symptoms) lines.push(rng.pick(SYMPTOM_LINES[s]));
  lines.push(fill(rng.pick(arch.lines.budget ?? ['수리비는 {budget} 안쪽이면 좋겠어요']), { budget: formatWon(budget) }));
  if (arch.lines.outro) lines.push(rng.pick(arch.lines.outro));
  req.lines = lines;
  return req;
}

export function expectedRepairCost(faults: Fault[], cat: Catalog): number {
  let cost = REPAIR_DIAG_FEE;
  for (const f of faults) {
    if (f.kind === 'dust') cost += REPAIR_CLEAN_FEE;
    else cost += (cat.byId.get(f.partId)?.msrp ?? 0) + REPAIR_SWAP_FEE;
  }
  return cost;
}

/** 수리 진행 상태: 새 부품으로 바꾼 칸, 청소한 칸 */
export interface RepairState {
  fresh: ReadonlySet<Category>;
  cleaned: ReadonlySet<Category>;
}

/** 지금 상태로 청구하는 적정 수리비 (실제로 바꾼 부품·청소 기준) */
export function repairFairPrice(newParts: Part[], cleaned: number): number {
  return REPAIR_DIAG_FEE + newParts.reduce((s, p) => s + p.msrp + REPAIR_SWAP_FEE, 0) + cleaned * REPAIR_CLEAN_FEE;
}

export function faultResolved(f: Fault, build: Build, st: RepairState): boolean {
  if (st.fresh.has(f.category) || build[f.category]?.id !== f.partId) return true; // 새 부품으로 교체됨
  return f.kind === 'dust' && st.cleaned.has(f.category);
}

export type TestResult = 'ok' | 'faulty' | 'dirty' | 'untestable';

/** 테스터기로 부품 하나 검사 */
export function testPart(req: CustomerRequest, build: Build, c: Category, st: RepairState): TestResult {
  if (!TESTABLE.includes(c)) return 'untestable';
  const f = req.repair?.faults.find((x) => x.category === c);
  if (!f || faultResolved(f, build, st)) return 'ok';
  return f.kind === 'dust' ? 'dirty' : 'faulty';
}

/** 전원 테스트: 호환성 + 남은 고장 */
export function repairPowerCheck(req: CustomerRequest, build: Build, st: RepairState): CompatResult {
  const compat = checkBuild(build);
  if (!compat.ok || !req.repair) return compat;
  const left = req.repair.faults.find((f) => !faultResolved(f, build, st));
  if (!left) return compat;
  const bootFail = SYMPTOM_BOOT_FAIL[left.symptom];
  return {
    ...compat,
    ok: false,
    bootFail,
    issues: [{ code: 'FAULT', severity: 'fatal', categories: [], message: SYMPTOM_STILL[left.symptom], bootFail }, ...compat.issues],
  };
}

export interface RepairEvalInput {
  request: CustomerRequest;
  build: Build;
  price: number;
  state: RepairState;
  /** 가게가 새로 넣은 부품 */
  newParts: Part[];
  minutes: number;
  starBonus?: number;
}

/** 수리 결과 평가 (SaleResult 모양으로 돌려줘서 정산 화면을 같이 씀) */
export function evaluateRepair(cat: Catalog, input: RepairEvalInput): SaleResult {
  const { request: req, build, price, state, minutes } = input;
  const compat = repairPowerCheck(req, build, state);
  const perf = computePerf(build, cat.games);
  const fair = repairFairPrice(input.newParts, state.cleaned.size);
  const unitCost = input.newParts.reduce((s, p) => s + p.cost, 0);
  const expected = req.referenceCost;
  const feedback: Feedback[] = [];
  const base = { compat, perf, fairPrice: fair, unitCost, feedback, perfFit: 1, prefFit: 1 };
  const fail = (outcome: SaleResult['outcome'], stars = 0): SaleResult => ({
    ...base, outcome, stars, score: 0, priceFit: 0, profit: 0, revenue: 0, repDelta: reputationDelta(outcome, stars),
  });

  if (!compat.ok) {
    feedback.push({ text: '아직 안 고쳐졌잖아요…', positive: false });
    return fail('boot_fail');
  }
  // 원래 있던 부품이 사라졌으면 (예: 그래픽카드를 빼버림)
  const lost = (Object.keys(req.existing ?? {}) as Category[]).filter((c) => req.existing![c] && !build[c]);
  if (lost.length) {
    feedback.push({ text: '어? 원래 있던 부품이 없어졌는데요?', positive: false });
    return fail('refused_unhappy', 1);
  }
  const maxPrice = req.budget * (1 + req.budgetFlex);
  if (price > maxPrice) {
    feedback.push({ text: '그 돈이면 새로 사는 게 낫겠어요', positive: false });
    return fail('refused_price');
  }

  feedback.push({ text: rngLine(req.seed, ['와 살았다! 정말 감사합니다', '다시 켜진다! 사장님 최고예요', '휴, 자료 날아간 줄 알았어요']), positive: true });
  let stars = 5;
  const r = price / expected;
  const room = Math.max(0.05, maxPrice / expected - 1);
  if (r > 1) {
    stars -= Math.min(2, ((r - 1) / room) * 1.5);
    if (price > req.budget) { stars -= 0.5; feedback.push({ text: '생각보다 많이 나왔네요…', positive: false }); }
  } else if (r <= 0.9) {
    feedback.push({ text: '수리비도 착하시네요', positive: true });
  }
  if (minutes <= REPAIR_QUICK_MINUTES) feedback.push({ text: '벌써 다 고치셨어요? 빠르시네요!', positive: true });
  else {
    stars -= Math.min(1.5, ((minutes - REPAIR_QUICK_MINUTES) / 20) * 0.5);
    if (minutes > REPAIR_QUICK_MINUTES + 20) feedback.push({ text: '생각보다 오래 걸렸네요', positive: false });
  }
  stars += input.starBonus ?? 0;
  stars = Math.max(0.5, Math.min(5, Math.round(stars * 2) / 2));
  if (stars < 2) {
    feedback.push({ text: '다음엔 다른 데 가볼게요', positive: false });
    return { ...fail('refused_unhappy', stars), score: stars / 5 };
  }
  return {
    ...base,
    outcome: 'sold',
    stars,
    score: stars / 5,
    priceFit: Math.min(1.1, 1 / r),
    profit: price - unitCost,
    revenue: price,
    repDelta: reputationDelta('sold', stars),
  };
}

function rngLine(seed: number, lines: string[]) {
  return lines[Math.abs(seed) % lines.length];
}
