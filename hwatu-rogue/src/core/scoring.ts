// 점수 = 칩 × 배율
//  - 칩: 먹은 카드마다 CARD_CHIPS 만큼 더함
//  - 배율: 1 + 고스톱 족보 점수 합 (+ 족보 강화 레벨 보너스)
//  - 부적·보스 훅이 사이사이에 끼어듦
// 결과는 최종 점수와 함께 "단계별 로그(steps)"를 돌려줌 → 연출은 이걸 순서대로 재생
import { BASE_MULT, CARD_CHIPS, MAX_ASSIGNMENT_COMBOS, YAKU_LEVEL_BONUS } from './balance';
import { getCardDef } from './cards';
import type { Modifier, ScoreApi, ScoringCard, ScoringState } from './modifiers';
import { DEFAULT_STATE } from './modifiers';
import type { CardInstance, Role, ScoreStep, YakuId, YakuResult } from './types';
import {
  DEFAULT_RULES,
  GUKJIN_AS_PI_ROLE,
  WILD_GWANG_ROLE,
  YAKU_ORDER,
  baseRole,
  countPi,
  evaluateYaku,
  type RoleEntry,
  type YakuRules,
} from './yaku';

export interface ScoreInput {
  /** 먹은 패 (표시·연출 순서대로) */
  captured: readonly CardInstance[];
  modifiers?: readonly Modifier[];
  /** 족보 강화 레벨. 없으면 1 */
  yakuLevels?: Partial<Record<YakuId, number>>;
  state?: Partial<ScoringState>;
}

export interface ScoreResult {
  total: number;
  chips: number;
  mult: number;
  yaku: YakuResult[];
  steps: ScoreStep[];
  /** 카드별로 최종 배정된 역할 (국진·와일드·복사가 무엇으로 쓰였는지) */
  roles: Record<string, Role>;
  piCount: number;
}

export function toScoringCards(cards: readonly CardInstance[]): ScoringCard[] {
  return cards.map((c) => ({ uid: c.uid, def: getCardDef(c.defId), ...(c.special ? { special: c.special } : {}) }));
}

const roleKey = (r: Role) => `${r.kind}|${r.piValue}|${[...r.tags].sort().join(',')}`;

function dedupe(roles: Role[]): Role[] {
  const seen = new Set<string>();
  return roles.filter((r) => {
    const k = roleKey(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 카드 한 장이 고를 수 있는 역할 후보 (복사 패 제외) */
function ownOptions(card: ScoringCard): Role[] {
  const base = baseRole(card.def, card.special);
  const opts = [base];
  if (card.def.tags.includes('gukjin')) opts.push(GUKJIN_AS_PI_ROLE);
  if (card.special === 'wild_gwang') opts.push(WILD_GWANG_ROLE);
  return dedupe(opts);
}

/** 모든 카드의 역할 후보. 복사 패는 다른 (복사 아닌) 카드의 역할 후보를 전부 가짐 */
export function roleOptions(cards: readonly ScoringCard[]): Role[][] {
  const own = cards.map(ownOptions);
  return cards.map((card, i) => {
    if (card.special !== 'copy') return own[i];
    const copied = cards.flatMap((other, j) =>
      j !== i && other.special !== 'copy'
        ? own[j].map((r) => ({ ...r, tags: [...r.tags], label: `복사: ${r.label}` }))
        : [],
    );
    return dedupe([...own[i], ...copied]);
  });
}

/** 역할이 정해진 상태에서 점수를 계산 */
function computeFixed(
  cards: readonly ScoringCard[],
  chosen: readonly Role[],
  modifiers: readonly Modifier[],
  yakuLevels: Partial<Record<YakuId, number>>,
  state: ScoringState,
): ScoreResult {
  // 1) 부적·보스가 역할을 고침
  const roles = chosen.map((r, i) =>
    modifiers.reduce((acc, m) => (m.adjustRole ? m.adjustRole(acc, cards[i]) : acc), r),
  );
  const roleByUid = new Map(cards.map((c, i) => [c.uid, roles[i]]));
  const entries: RoleEntry[] = cards.map((c, i) => ({ uid: c.uid, role: roles[i] }));

  // 2) 규칙 비틀기 → 족보 판정 → 족보 점수 조정
  const rules: YakuRules = { ...DEFAULT_RULES };
  for (const m of modifiers) m.rules?.(rules);
  const yaku = evaluateYaku(entries, rules)
    .map((y) => ({
      ...y,
      points: modifiers.reduce((p, m) => (m.adjustYakuPoints ? m.adjustYakuPoints(p, y) : p), y.points),
    }))
    .filter((y) => y.points > 0)
    .sort((a, b) => YAKU_ORDER.indexOf(a.id) - YAKU_ORDER.indexOf(b.id));

  // 3) 칩·배율 누적 + 단계 기록
  let chips = 0;
  let mult = BASE_MULT;
  const steps: ScoreStep[] = [];
  let ctx: Pick<ScoreStep, 'source' | 'cardUid' | 'yakuId' | 'modifierId'> = { source: 'card' };

  const push = (op: ScoreStep['op'], amount: number, label: string) => {
    if (op === 'chips') chips += amount;
    else if (op === 'mult') mult += amount;
    else mult *= amount;
    steps.push({ op, amount, chips, mult, label, ...ctx });
  };

  const api = (modifierId: string): ScoreApi => ({
    get chips() {
      return chips;
    },
    get mult() {
      return mult;
    },
    state,
    cards,
    yaku,
    roleOf: (uid) => {
      const r = roleByUid.get(uid);
      if (!r) throw new Error(`없는 카드 uid: ${uid}`);
      return r;
    },
    addChips: (n, label) => withModifier(modifierId, () => n !== 0 && push('chips', n, label)),
    addMult: (n, label) => withModifier(modifierId, () => n !== 0 && push('mult', n, label)),
    xMult: (f, label) => withModifier(modifierId, () => f !== 1 && push('xmult', f, label)),
  });

  function withModifier(modifierId: string, fn: () => void) {
    const prev = ctx;
    ctx = { ...prev, source: 'modifier', modifierId };
    fn();
    ctx = prev;
  }

  // 3-1) 카드 칩
  cards.forEach((card, i) => {
    const role = roles[i];
    let c = CARD_CHIPS[role.kind] * (role.kind === 'pi' ? role.piValue : 1);
    for (const m of modifiers) if (m.adjustCardChips) c = m.adjustCardChips(c, card, role);
    ctx = { source: 'card', cardUid: card.uid };
    if (c !== 0) push('chips', c, role.label);
    for (const m of modifiers) m.onCardScored?.(api(m.id), card, role);
  });

  // 3-2) 족보 배율 (+ 강화 레벨)
  for (const y of yaku) {
    ctx = { source: 'yaku', yakuId: y.id };
    push('mult', y.points, y.label);
    const level = yakuLevels[y.id] ?? 1;
    if (level > 1) {
      const bonus = YAKU_LEVEL_BONUS[y.id];
      ctx = { source: 'level', yakuId: y.id };
      push('chips', bonus.chips * (level - 1), `${y.label} Lv.${level}`);
      push('mult', bonus.mult * (level - 1), `${y.label} Lv.${level}`);
    }
    for (const m of modifiers) m.onYakuScored?.(api(m.id), y);
  }

  // 3-3) 마무리 훅
  ctx = { source: 'modifier' };
  for (const m of modifiers) m.onFinal?.(api(m.id));

  return {
    total: Math.floor(chips * mult),
    chips,
    mult,
    yaku,
    steps,
    roles: Object.fromEntries(roleByUid),
    piCount: countPi(entries),
  };
}

/**
 * 먹은 패의 점수 계산.
 * 국진·와일드 광·복사 패처럼 역할을 고를 수 있는 카드는 최종 점수가 가장 높아지는 조합을 자동으로 고름.
 */
export function scoreCaptured(input: ScoreInput): ScoreResult {
  const cards = toScoringCards(input.captured);
  const modifiers = input.modifiers ?? [];
  const levels = input.yakuLevels ?? {};
  const state: ScoringState = { ...DEFAULT_STATE, ...input.state };
  const options = roleOptions(cards);
  const run = (chosen: Role[]) => computeFixed(cards, chosen, modifiers, levels, state);

  const flexible = options.map((o, i) => (o.length > 1 ? i : -1)).filter((i) => i >= 0);
  const combos = flexible.reduce((n, i) => n * options[i].length, 1);
  const chosen = options.map((o) => o[0]);

  if (combos <= MAX_ASSIGNMENT_COMBOS) {
    // 전부 시도
    let best = run(chosen);
    const idx = flexible.map(() => 0);
    for (let k = 1; k < combos; k++) {
      // 다음 조합으로 (자리올림)
      for (let p = 0; p < idx.length; p++) {
        idx[p]++;
        if (idx[p] < options[flexible[p]].length) break;
        idx[p] = 0;
      }
      flexible.forEach((ci, p) => (chosen[ci] = options[ci][idx[p]]));
      const r = run(chosen);
      if (r.total > best.total) best = r;
    }
    return best;
  }

  // 경우의 수가 너무 많으면: 카드 하나씩 가장 좋은 역할로 바꾸기를 두 바퀴
  let best = run(chosen);
  for (let pass = 0; pass < 2; pass++) {
    for (const ci of flexible) {
      for (const opt of options[ci]) {
        const trial = [...chosen];
        trial[ci] = opt;
        const r = run(trial);
        if (r.total > best.total) {
          best = r;
          chosen[ci] = opt;
        }
      }
    }
  }
  return best;
}
