// 손님 유형(템플릿) + 평판(난이도) + 시드 → 구체적인 요청.
// 생성된 요청은 항상 "현재 해금된 부품으로 풀 수 있음"을 보장합니다.

import type { Catalog } from './catalog';
import { unlockedFilter } from './catalog';
import type { Entitlements } from './entitlements';
import type {
  Archetype, Build, Category, CustomerRequest, Grade, Part, Prefs, QuoteInfo, SpecKey, Target,
} from './types';
import { createRng, type Rng } from './rng';
import { solveCheapest, type SolveResult } from './solver';
import { ASSEMBLY_FEE, ceilTo, priceUnit } from './economy';
import { checkBuild, powerDraw } from './compat';
import { fill, formatStorage, formatWon, josa } from './text';
import { generateRepairRequest } from './repair';

/** 평판 → 난이도 0~1 */
export function difficultyFor(reputation: number): number {
  return Math.max(0, Math.min(1, reputation / 150));
}

export function availableArchetypes(cat: Catalog, reputation: number): Archetype[] {
  return cat.archetypes.filter((a) => a.minRep <= reputation);
}

const SPEC_STEPS: Record<SpecKey, number[]> = {
  ramGB: [8, 16, 32, 64, 128],
  vramGB: [6, 8, 12, 16, 20, 24],
  storageGB: [256, 500, 1000, 2000, 4000],
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface GenerateOptions {
  seed: number;
  reputation: number;
  archetypeId?: string;
  entitlements?: Entitlements;
  /** 수리 육안 점검 단서 확률 보너스 (진단 키트) */
  clueBonus?: number;
}

export function generateRequest(cat: Catalog, opts: GenerateOptions): CustomerRequest {
  const rng = createRng(opts.seed);
  const pool = availableArchetypes(cat, opts.reputation);
  const arch = opts.archetypeId ? cat.archetypesById.get(opts.archetypeId) : rng.pick(pool);
  if (!arch) throw new Error(`손님 유형 없음: ${opts.archetypeId}`);

  const filter = unlockedFilter(opts.reputation, opts.entitlements);
  const level = Math.max(0, Math.min(1, difficultyFor(opts.reputation) + rng.range(-0.15, 0.15)));

  if (arch.special === 'repair') {
    return generateRepairRequest(cat, { arch, rng, filter, level, reputation: opts.reputation, seed: opts.seed, clueBonus: opts.clueBonus });
  }

  let targets = rollTargets(arch, level, rng);
  const prefs = rollPrefs(arch, rng);
  const quantity = rng.int(arch.quantity[0], arch.quantity[1]);

  // ── 업그레이드 의뢰: 저사양 기존 PC를 만들고 GPU·파워만 교체 가능 ──
  let existing: Build | undefined;
  let locked: Category[] | undefined;
  if (arch.special === 'upgrade') {
    const tier1 = (p: Part) => p.tier === 1 && filter(p);
    const old = solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'rift', minGrade: 2 }], filter: tier1 });
    if (!old) throw new Error('업그레이드용 기존 PC 생성 실패');
    // 기존 PC는 미들타워에 들어있다고 가정 (그래픽카드 교체 여지)
    const midCase = cat.byCategory.case.find((c) => c.id === 'case_mid_b');
    existing = { ...old.build, case: midCase ?? old.build.case };
    locked = ['cpu', 'mobo', 'ram', 'ssd', 'case', 'cooler'];
  }

  // ── 풀 수 있을 때까지 목표를 낮춤 ──
  let solved: SolveResult | null = null;
  for (let attempt = 0; attempt < 12 && !solved; attempt++) {
    solved = solveCheapest(cat, { targets, prefs, filter, locked, existing });
    if (!solved) {
      const relaxed = relaxTargets(targets);
      if (relaxed === null) {
        if (prefs.small) { prefs.small = false; continue; }
        break;
      }
      targets = relaxed;
    }
  }
  if (!solved) throw new Error(`요청 생성 실패: ${arch.id} (seed ${opts.seed})`);

  // ── 견적 뽑아온 고수: 정답 견적에 오류 1개를 섞음 ──
  let quote: QuoteInfo | undefined;
  let referenceMsrp = solved.msrp;
  if (arch.special === 'quote') {
    quote = makeFlawedQuote(cat, solved.build, filter, rng);
    const quoteMsrp = quote.partIds.reduce((s, id) => s + (cat.byId.get(id)?.msrp ?? 0), 0);
    referenceMsrp = Math.max(referenceMsrp, quoteMsrp);
  }

  const referenceCost = referenceMsrp + ASSEMBLY_FEE;
  const slack = lerp(arch.slack[0], arch.slack[1], level) * rng.range(0.98, 1.04);
  let budget = ceilTo(referenceCost * slack, priceUnit(referenceCost * slack));
  if (budget < referenceCost) budget = ceilTo(referenceCost, 10000);

  const req: CustomerRequest = {
    archetypeId: arch.id,
    seed: opts.seed,
    quantity,
    budget,
    budgetFlex: arch.budgetFlex,
    targets,
    prefs,
    existing,
    locked,
    quote,
    lines: [],
    referenceCost,
  };
  req.lines = writeLines(cat, arch, req, rng);
  return req;
}

// ─────────────────────────────────────────────────────────────

function rollTargets(arch: Archetype, level: number, rng: Rng): Target[] {
  const out: Target[] = [];
  for (const t of arch.targets) {
    if (t.kind === 'game') {
      const [c0, c1] = t.count ?? [1, 1];
      const [g0, g1] = t.grade ?? [2, 2];
      const games = rng.shuffle(t.pool ?? []).slice(0, rng.int(c0, c1));
      for (const gameId of games) {
        const g = Math.round(lerp(g0, g1, level * rng.range(0.7, 1.15)));
        out.push({ kind: 'game', gameId, minGrade: Math.max(1, Math.min(4, g)) as Grade });
      }
    } else if (t.kind === 'workload' && t.workload) {
      const [m0, m1] = t.min ?? [40, 40];
      out.push({ kind: 'workload', workload: t.workload, min: Math.round(lerp(m0, m1, level)) });
    } else if (t.kind === 'spec' && t.spec) {
      const [m0, m1] = t.min ?? [0, 0];
      const raw = lerp(m0, m1, level);
      const steps = SPEC_STEPS[t.spec];
      const snapped = steps.find((s) => s >= raw - 0.001) ?? steps[steps.length - 1];
      out.push({ kind: 'spec', spec: t.spec, min: snapped });
    }
  }
  return out;
}

function rollPrefs(arch: Archetype, rng: Rng): Prefs {
  const p: Prefs = {};
  for (const k of ['white', 'rgb', 'small', 'quiet'] as const) {
    const chance = arch.prefs[k] ?? 0;
    if (chance > 0 && rng.chance(chance)) p[k] = true;
  }
  return p;
}

/** 가장 높은 요구치를 한 단계 낮춤. 더 낮출 게 없으면 null */
export function relaxTargets(targets: Target[]): Target[] | null {
  let changed = false;
  const out = targets.map((t): Target => {
    if (changed) return t;
    if (t.kind === 'game' && t.minGrade > 1) { changed = true; return { ...t, minGrade: (t.minGrade - 1) as Grade }; }
    if (t.kind === 'workload' && t.min > 20) { changed = true; return { ...t, min: Math.round(t.min * 0.9) }; }
    if (t.kind === 'spec') {
      const steps = SPEC_STEPS[t.spec];
      const i = steps.indexOf(t.min);
      if (i > 0) { changed = true; return { ...t, min: steps[i - 1] }; }
    }
    return t;
  });
  // 앞쪽 목표부터 낮추면 한쪽만 계속 깎이므로, 바뀐 목표를 맨 뒤로 보내 번갈아 낮춤
  if (!changed) return null;
  const idx = out.findIndex((t, i) => t !== targets[i]);
  const [moved] = out.splice(idx, 1);
  out.push(moved);
  return out;
}

function makeFlawedQuote(cat: Catalog, good: Build, filter: (p: Part) => boolean, rng: Rng): QuoteInfo {
  const cpu = good.cpu!, ram = good.ram!, mobo = good.mobo!;
  const candidates: { category: Category; part: Part }[] = [];

  const wrongMobo = cat.byCategory.mobo.find((m) => filter(m) && m.socket !== cpu.socket && m.ramType === ram.ramType && m.formFactor === mobo.formFactor)
    ?? cat.byCategory.mobo.find((m) => filter(m) && m.socket !== cpu.socket);
  if (wrongMobo) candidates.push({ category: 'mobo', part: wrongMobo });

  const wrongRam = cat.byCategory.ram.find((r) => filter(r) && r.ramType !== mobo.ramType && r.capacityGB >= ram.capacityGB && r.sticks <= mobo.ramSlots);
  if (wrongRam) candidates.push({ category: 'ram', part: wrongRam });

  const draw = powerDraw(good);
  const weakPsus = cat.byCategory.psu.filter((p) => filter(p) && p.wattage < draw);
  if (weakPsus.length) candidates.push({ category: 'psu', part: weakPsus[weakPsus.length - 1] });

  if (!candidates.length) throw new Error('오류 견적 후보 없음');
  const flaw = rng.pick(candidates);
  const flawed: Build = { ...good, [flaw.category]: flaw.part };
  if (checkBuild(flawed).ok) throw new Error('오류 견적이 정상 부팅됨 — 데이터 확인 필요');
  return {
    partIds: Object.values(flawed).filter(Boolean).map((p) => (p as Part).id),
    flawedCategory: flaw.category,
    flawedPartId: flaw.part.id,
  };
}

// ── 대사 ────────────────────────────────────────────────────

const GAME_LINES: Record<number, string[]> = {
  1: ['{game} 돌아가기만 하면 돼요'],
  2: ['{game} 무난하게 돌아가는 거요', '{game} 렉만 안 걸리면 돼요'],
  3: ['{game} 옵션 좀 올려서 하고 싶어요', '{game} 고옵으로 쾌적하게요'],
  4: ['{game} 풀옵 144 뽑고 싶어요', '{game} 옵션 다 켜고 할 거예요'],
};

function writeLines(cat: Catalog, arch: Archetype, req: CustomerRequest, rng: Rng): string[] {
  const lines: string[] = [rng.pick(arch.lines.intro)];

  if (req.quote) {
    lines.push('(견적서를 내민다)');
  } else {
    // 게임: 같은 등급끼리 묶어서 "협곡이랑 배로 …"
    const games = req.targets.filter((t): t is Extract<Target, { kind: 'game' }> => t.kind === 'game');
    const byGrade = new Map<number, string[]>();
    for (const g of games) {
      const name = cat.gamesById.get(g.gameId)?.short ?? g.gameId;
      byGrade.set(g.minGrade, [...(byGrade.get(g.minGrade) ?? []), name]);
    }
    for (const [grade, names] of byGrade) {
      const joined = names.length === 1 ? names[0] : names.slice(0, -1).map((n) => josa(n, '이랑', '랑')).join(' ') + ' ' + names[names.length - 1];
      const tpl = arch.lines.game ? rng.pick(arch.lines.game) : rng.pick(GAME_LINES[grade]);
      lines.push(fill(tpl, { game: joined }));
    }
    for (const t of req.targets) {
      if (t.kind === 'workload') lines.push(workloadLine(t.workload, t.min, rng));
      if (t.kind === 'spec') lines.push(specLine(t.spec, t.min));
    }
  }

  const arch_ = cat.archetypesById.get(req.archetypeId)!;
  const budgetText = formatWon(req.budget);
  if (arch_.budgetMode === 'unlimited') lines.push(rng.pick(arch.lines.budget ?? ['가격은 상관없어요']));
  else lines.push(fill(rng.pick(arch.lines.budget ?? ['{budget} 안쪽으로요', '예산은 {budget}까지예요']), { budget: budgetText, qty: req.quantity }));

  if (req.prefs.white) lines.push('본체는 화이트로 맞춰주세요');
  if (req.prefs.rgb) lines.push('RGB 번쩍번쩍한 거 좋아요');
  if (req.prefs.small) lines.push('최대한 작은 걸로요');
  if (req.prefs.quiet) lines.push('소음 적은 게 좋아요');
  if (arch.lines.outro) lines.push(rng.pick(arch.lines.outro));
  return lines;
}

function workloadLine(w: string, min: number, rng: Rng): string {
  switch (w) {
    case 'editing': return min >= 65 ? '4K 편집해도 타임라인 안 끊기게요' : '영상 편집할 때 버벅이지 않게요';
    case 'streaming': return '방송 켜고 게임해도 안 끊기게요';
    case 'office': return rng.pick(['엑셀이랑 메신저만 잘 되면 돼요', '문서 작업만 쾌적하면 돼요']);
    case 'ai': return '로컬에서 AI 모델 돌려볼 거예요';
    default: return '어떤 게임이든 다 잘 돌아갔으면 해요';
  }
}

function specLine(spec: SpecKey, min: number): string {
  switch (spec) {
    case 'ramGB': return `램은 ${min}기가 이상으로요`;
    case 'vramGB': return `그래픽 메모리 ${min}기가는 넘어야 돼요`;
    case 'storageGB': return `저장공간 ${formatStorage(min)} 이상이요`;
  }
}
