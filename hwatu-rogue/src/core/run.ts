// 런(한 판의 연속) 상태: 돈, 덱, 부적, 족보 강화 레벨.
// 모든 값이 JSON 으로 저장 가능한 형태 (4단계 이어하기에서 그대로 저장).
import { targetForRound } from './balance';
import { makeStandardDeck } from './cards';
import type { Modifier } from './modifiers';
import { RELICS, type RelicId } from './relics';
import { Rng } from './rng';
import type { RoundConfig, RoundState } from './round';
import type { CardInstance, YakuId } from './types';

export const RELIC_SLOTS = 5;
/** 카드 제거로 줄일 수 있는 최소 덱 장수 */
export const MIN_DECK = 24;
export const STARTING_MONEY = 4;

export interface RunState {
  version: 1;
  seed: number;
  /** 런 전용 난수 상태 (판 배분·상점 진열에 사용) */
  rng: number;
  roundIndex: number;
  money: number;
  deck: CardInstance[];
  relics: RelicId[];
  yakuLevels: Partial<Record<YakuId, number>>;
  /** 이번 런에서 카드 제거를 한 횟수 (제거 가격이 오름) */
  removeCount: number;
}

export function createRun(seed: number): RunState {
  return {
    version: 1,
    seed,
    rng: seed,
    roundIndex: 0,
    money: STARTING_MONEY,
    deck: makeStandardDeck(),
    relics: [],
    yakuLevels: {},
    removeCount: 0,
  };
}

/** 런 난수를 한 번 쓰고 상태를 갱신. fn 안에서 Rng 를 마음껏 써도 됨 */
export function withRng<T>(run: RunState, fn: (rng: Rng) => T): { run: RunState; value: T } {
  const rng = Rng.fromState(run.rng);
  const value = fn(rng);
  return { run: { ...run, rng: rng.state }, value };
}

export function relicModifiers(run: RunState): Modifier[] {
  return run.relics.map((id) => RELICS[id]);
}

/** 다음 판 설정. extra 는 보스 규칙 등 (4단계) */
export function nextRoundConfig(run: RunState, extra: readonly Modifier[] = []): { run: RunState; config: RoundConfig } {
  const { run: r, value: seed } = withRng(run, (rng) => rng.int(0, 2 ** 31));
  return {
    run: r,
    config: {
      seed,
      target: targetForRound(run.roundIndex),
      deck: run.deck,
      modifiers: [...relicModifiers(run), ...extra],
      yakuLevels: run.yakuLevels,
      money: run.money,
    },
  };
}

export interface RewardLine {
  label: string;
  amount: number;
}

export interface Reward {
  lines: RewardLine[];
  total: number;
}

export const REWARD = {
  base: 4,
  perTurnLeft: 1,
  /** 가진 돈 $5마다 $1, 최대 $5 */
  interestPer: 5,
  interestMax: 5,
};

/** 판 클리어 보상 */
export function computeReward(run: RunState, round: RoundState, score: number): Reward {
  const lines: RewardLine[] = [{ label: '판 클리어', amount: REWARD.base }];
  if (round.turnsLeft > 0) lines.push({ label: `남은 턴 ${round.turnsLeft}`, amount: round.turnsLeft * REWARD.perTurnLeft });
  const interest = Math.min(REWARD.interestMax, Math.floor(run.money / REWARD.interestPer));
  if (interest > 0) lines.push({ label: `이자 ($${REWARD.interestPer}당 $1)`, amount: interest });
  const info = {
    turnsLeft: round.turnsLeft,
    money: run.money,
    score,
    target: round.target,
    ...round.stats,
  };
  for (const id of run.relics) {
    const bonus = RELICS[id].rewardBonus?.(info) ?? 0;
    if (bonus) lines.push({ label: RELICS[id].name, amount: bonus });
  }
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) };
}

/** 판을 클리어하고 보상을 받음 → 다음 판으로 */
export function applyClear(run: RunState, reward: Reward): RunState {
  return { ...run, money: run.money + reward.total, roundIndex: run.roundIndex + 1 };
}
