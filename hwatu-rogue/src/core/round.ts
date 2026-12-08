// 한 판(라운드) 규칙. Phaser 없이 상태만 다룸 → 테스트 가능.
//
// 한 턴 진행 (고스톱 방식 + 뒤집기):
//  1) 손패 1장을 냄 → 바닥에 같은 월이 있으면 짝을 지음 (없으면 바닥에 놓임)
//  2) 더미 맨 위 1장을 뒤집음 → 같은 월이 있으면 먹음
//  - 쪽: 낸 패가 짝이 없어 바닥에 놓였는데 뒤집은 패가 같은 월 → 둘 다 먹음
//  - 뻑: 낸 패로 1장과 짝을 지었는데 뒤집은 패도 같은 월 → 3장 모두 바닥에 남음
//  - 따닥: 바닥 2장 중 하나와 짝을 지었는데 뒤집은 패가 같은 월 → 4장 모두 먹음
//  - 바닥에 같은 월이 3장 있으면 (뻑 더미 포함) 4번째 패로 전부 먹음
// 판은 턴을 다 쓰거나 "스톱"을 누르면 끝나고, 먹은 패 전체로 점수를 계산.
import { makeStandardDeck, getCardDef } from './cards';
import type { Modifier, RoundShape } from './modifiers';
import { Rng } from './rng';
import { scoreCaptured, type ScoreResult } from './scoring';
import type { CardInstance, YakuId } from './types';

export interface RoundConfig {
  seed: number;
  target: number;
  /** 사용할 덱. 없으면 기본 48장 */
  deck?: readonly CardInstance[];
  handSize?: number;
  floorSize?: number;
  turns?: number;
  modifiers?: readonly Modifier[];
  yakuLevels?: Partial<Record<YakuId, number>>;
  /** 가진 돈 (복주머니 같은 부적용) */
  money?: number;
}

export const ROUND_DEFAULTS = { handSize: 8, floorSize: 8, turns: 5 } as const;

export interface RoundStats {
  jjok: number;
  ppeok: number;
  ttadak: number;
}

export interface RoundState {
  target: number;
  turnsTotal: number;
  turnsLeft: number;
  hand: CardInstance[];
  floor: CardInstance[];
  drawPile: CardInstance[];
  captured: CardInstance[];
  stats: RoundStats;
  /** 스톱을 눌렀거나 턴을 다 써서 끝났는지 */
  stopped: boolean;
  modifiers: readonly Modifier[];
  yakuLevels: Partial<Record<YakuId, number>>;
  money: number;
}

export type TurnEvent =
  /** 손패를 냄. onto = 그때 바닥에 있던 같은 월 카드 */
  | { type: 'play'; card: CardInstance; onto: CardInstance[] }
  /** 더미를 뒤집음 */
  | { type: 'flip'; card: CardInstance; onto: CardInstance[] }
  | { type: 'jjok'; cards: CardInstance[] }
  | { type: 'ppeok'; cards: CardInstance[] }
  | { type: 'ttadak'; cards: CardInstance[] }
  /** 바닥 → 먹은 패 */
  | { type: 'capture'; cards: CardInstance[] };

export interface TurnResult {
  state: RoundState;
  events: TurnEvent[];
}

const monthOf = (c: CardInstance) => getCardDef(c.defId).month;

export function createRound(cfg: RoundConfig): RoundState {
  const shape: RoundShape = {
    handSize: cfg.handSize ?? ROUND_DEFAULTS.handSize,
    floorSize: cfg.floorSize ?? ROUND_DEFAULTS.floorSize,
    turns: cfg.turns ?? ROUND_DEFAULTS.turns,
  };
  for (const m of cfg.modifiers ?? []) m.adjustRound?.(shape);
  const deck = new Rng(cfg.seed).shuffle(cfg.deck ?? makeStandardDeck());
  // 덱이 작으면 바닥패부터 줄임 (손패는 지킴)
  const handSize = Math.max(1, Math.min(shape.handSize, deck.length));
  const floorSize = Math.max(0, Math.min(shape.floorSize, deck.length - handSize));
  const turns = Math.max(1, shape.turns);
  return {
    target: cfg.target,
    turnsTotal: Math.min(turns, handSize),
    turnsLeft: Math.min(turns, handSize),
    hand: deck.slice(0, handSize),
    floor: deck.slice(handSize, handSize + floorSize),
    drawPile: deck.slice(handSize + floorSize),
    captured: [],
    stats: { jjok: 0, ppeok: 0, ttadak: 0 },
    stopped: false,
    modifiers: cfg.modifiers ?? [],
    yakuLevels: cfg.yakuLevels ?? {},
    money: cfg.money ?? 0,
  };
}

/** 바닥에서 이 카드와 같은 월인 카드들 */
export function floorMatches(state: RoundState, card: CardInstance): CardInstance[] {
  const m = monthOf(card);
  return state.floor.filter((f) => monthOf(f) === m);
}

export function isRoundOver(state: RoundState): boolean {
  return state.stopped || state.turnsLeft <= 0 || state.hand.length === 0;
}

/** 현재 먹은 패의 점수 (판 도중 미리보기 / 판 끝 최종 계산 공용) */
export function scoreRound(state: RoundState): ScoreResult {
  return scoreCaptured({
    captured: state.captured,
    modifiers: state.modifiers,
    yakuLevels: state.yakuLevels,
    state: { turnsLeft: state.turnsLeft, money: state.money, ...state.stats },
  });
}

/** 짝 후보가 2장일 때 자동 선택: 먹은 뒤 점수가 가장 높은 쪽, 같으면 광 > 열끗 > 띠 > 피 */
export function chooseBestTarget(
  state: RoundState,
  candidates: readonly CardInstance[],
  alsoTaking: readonly CardInstance[],
): CardInstance {
  const rank = { gwang: 3, yeol: 2, tti: 1, pi: 0 } as const;
  let best = candidates[0];
  let bestScore = -1;
  let bestRank = -1;
  for (const c of candidates) {
    const s = scoreCaptured({
      captured: [...state.captured, ...alsoTaking, c],
      modifiers: state.modifiers,
      yakuLevels: state.yakuLevels,
    }).total;
    const def = getCardDef(c.defId);
    const r = rank[def.kind] * 10 + def.pi;
    if (s > bestScore || (s === bestScore && r > bestRank)) {
      best = c;
      bestScore = s;
      bestRank = r;
    }
  }
  return best;
}

/**
 * 손패 한 장을 냄. targetUid 는 바닥에 같은 월이 2장일 때 고른 카드 (없으면 자동 선택).
 * 원래 상태는 바꾸지 않고 새 상태와 연출용 이벤트 목록을 돌려줌.
 */
export function playCard(prev: RoundState, handUid: string, targetUid?: string): TurnResult {
  if (isRoundOver(prev)) throw new Error('이미 끝난 판');
  const played = prev.hand.find((c) => c.uid === handUid);
  if (!played) throw new Error(`손패에 없는 카드: ${handUid}`);

  const state: RoundState = {
    ...prev,
    hand: prev.hand.filter((c) => c.uid !== handUid),
    floor: [...prev.floor],
    drawPile: [...prev.drawPile],
    captured: [...prev.captured],
    stats: { ...prev.stats },
  };
  const events: TurnEvent[] = [];
  const removeFromFloor = (cards: CardInstance[]) => {
    const ids = new Set(cards.map((c) => c.uid));
    state.floor = state.floor.filter((c) => !ids.has(c.uid));
  };
  const capture = (cards: CardInstance[]) => {
    removeFromFloor(cards);
    state.captured.push(...cards);
    events.push({ type: 'capture', cards });
  };

  // 1) 손패 내기
  const m1 = floorMatches(state, played);
  events.push({ type: 'play', card: played, onto: m1 });
  state.floor.push(played);

  let pending: CardInstance[] = []; // 뒤집기 결과에 따라 먹을 패
  if (m1.length === 1) pending = [played, m1[0]];
  else if (m1.length === 2) {
    const t = m1.find((c) => c.uid === targetUid) ?? chooseBestTarget(state, m1, [played]);
    pending = [played, t];
  } else if (m1.length >= 3) pending = [played, ...m1];

  // 2) 더미 뒤집기
  const flipped = state.drawPile.shift();
  if (flipped && monthOf(flipped) === monthOf(played) && m1.length <= 2) {
    const onto = floorMatches(state, flipped);
    events.push({ type: 'flip', card: flipped, onto });
    state.floor.push(flipped);
    if (m1.length === 0) {
      state.stats.jjok++;
      events.push({ type: 'jjok', cards: [played, flipped] });
      capture([played, flipped]);
    } else if (m1.length === 1) {
      state.stats.ppeok++;
      events.push({ type: 'ppeok', cards: [played, m1[0], flipped] }); // 셋 다 바닥에 남음
    } else {
      state.stats.ttadak++;
      events.push({ type: 'ttadak', cards: [played, ...m1, flipped] });
      capture([played, ...m1, flipped]);
    }
  } else {
    if (pending.length) capture(pending);
    if (flipped) {
      const mf = floorMatches(state, flipped);
      events.push({ type: 'flip', card: flipped, onto: mf });
      state.floor.push(flipped);
      if (mf.length === 1) capture([flipped, mf[0]]);
      else if (mf.length === 2) capture([flipped, chooseBestTarget(state, mf, [flipped])]);
      else if (mf.length >= 3) capture([flipped, ...mf]);
    }
  }

  state.turnsLeft--;
  if (state.turnsLeft <= 0 || state.hand.length === 0) state.stopped = true;
  return { state, events };
}

/** 스톱: 남은 턴을 남긴 채 판을 끝냄 */
export function stopRound(prev: RoundState): RoundState {
  return { ...prev, stopped: true };
}

export interface RoundOutcome {
  score: ScoreResult;
  cleared: boolean;
}

export function finishRound(state: RoundState): RoundOutcome {
  const score = scoreRound(state);
  return { score, cleared: score.total >= state.target };
}
