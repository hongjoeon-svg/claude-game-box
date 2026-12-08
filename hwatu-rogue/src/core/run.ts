// 런(한 판의 연속) 상태: 돈, 덱, 부적, 족보 강화 레벨.
// 모든 값이 JSON 으로 저장 가능한 형태 (이어하기에서 그대로 저장).
//
// 1회차 = 8판. 3·6판은 보스판, 8판은 최종 보스. 8판을 깨면 엔딩, 이후 무한 모드(3판마다 보스).
import { targetForRound } from './balance';
import { BOSSES, FINAL_BOSSES, NORMAL_BOSSES, type BossDef, type BossId } from './bosses';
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
/** 1회차 판 수 */
export const ANTE_ROUNDS = 8;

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
  /** 아직 해금 안 돼서 상점에 안 나오는 부적 (런 시작 시점 기준) */
  lockedRelics: RelicId[];
  /** 이번 런에서 엔딩을 봤는지 (이후는 무한 모드) */
  cleared: boolean;
}

export function createRun(seed: number, lockedRelics: readonly RelicId[] = []): RunState {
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
    lockedRelics: [...lockedRelics],
    cleared: false,
  };
}

/** 런 난수를 한 번 쓰고 상태를 갱신. fn 안에서 Rng 를 마음껏 써도 됨 */
export function withRng<T>(run: RunState, fn: (rng: Rng) => T): { run: RunState; value: T } {
  const rng = Rng.fromState(run.rng);
  const value = fn(rng);
  return { run: { ...run, rng: rng.state }, value };
}

// ───────────────────────── 보스 ─────────────────────────

export function isFinalRound(roundIndex: number): boolean {
  return roundIndex === ANTE_ROUNDS - 1;
}

/** 3판마다(3, 6, 9 …) + 8판 */
export function isBossRound(roundIndex: number): boolean {
  return (roundIndex + 1) % 3 === 0 || isFinalRound(roundIndex);
}

/**
 * 이 판의 보스. 런 시드로 미리 정해져 있어서 상점에서 다음 보스를 미리 볼 수 있음.
 * 일반 보스는 시드로 섞은 순서대로 돌아가며 나와서 한 런에서 겹치지 않음 (다 쓰면 반복).
 */
export function bossForRound(run: RunState, roundIndex: number): BossId | null {
  if (!isBossRound(roundIndex)) return null;
  if (isFinalRound(roundIndex)) return new Rng(run.seed ^ 0x5eed).pick(FINAL_BOSSES);
  const order = new Rng(run.seed ^ 0xb055).shuffle(NORMAL_BOSSES);
  // 이 판 앞에 일반 보스판이 몇 번 있었는지
  let n = 0;
  for (let i = 0; i < roundIndex; i++) if (isBossRound(i) && !isFinalRound(i)) n++;
  return order[n % order.length];
}

export function bossDef(id: BossId): BossDef {
  return BOSSES[id];
}

/** 이번 판에 작동하는 부적 (보스 '봉인' 등 반영) */
export function activeRelics(run: RunState, boss: BossId | null): RelicId[] {
  const def = boss ? bossDef(boss) : null;
  return def?.filterRelics ? def.filterRelics(run.relics) : [...run.relics];
}

export function relicModifiers(ids: readonly RelicId[]): Modifier[] {
  return ids.map((id) => RELICS[id]);
}

/** 다음 판 설정: 부적 → 보스 순서로 적용 */
export function nextRoundConfig(run: RunState): { run: RunState; config: RoundConfig; boss: BossId | null } {
  const boss = bossForRound(run, run.roundIndex);
  const { run: r, value: seed } = withRng(run, (rng) => rng.int(0, 2 ** 31));
  return {
    run: r,
    boss,
    config: {
      seed,
      target: targetForRound(run.roundIndex),
      deck: run.deck,
      modifiers: [...relicModifiers(activeRelics(run, boss)), ...(boss ? [bossDef(boss)] : [])],
      yakuLevels: run.yakuLevels,
      money: run.money,
    },
  };
}

/** 저장된 판을 이어할 때 modifier(함수)를 다시 붙이기 위한 목록 */
export function roundModifiers(run: RunState, boss: BossId | null): Modifier[] {
  return [...relicModifiers(activeRelics(run, boss)), ...(boss ? [bossDef(boss)] : [])];
}

// ───────────────────────── 보상 ─────────────────────────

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
  boss: 3,
  perTurnLeft: 1,
  /** 가진 돈 $5마다 $1, 최대 $5 */
  interestPer: 5,
  interestMax: 5,
};

/** 판 클리어 보상 */
export function computeReward(run: RunState, round: RoundState, score: number): Reward {
  const lines: RewardLine[] = [{ label: '판 클리어', amount: REWARD.base }];
  if (isBossRound(run.roundIndex)) lines.push({ label: '보스 격파', amount: REWARD.boss });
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

/** 판을 클리어하고 보상을 받음 → 다음 판으로. 8판을 깨면 cleared */
export function applyClear(run: RunState, reward: Reward): RunState {
  return {
    ...run,
    money: run.money + reward.total,
    roundIndex: run.roundIndex + 1,
    cleared: run.cleared || run.roundIndex + 1 >= ANTE_ROUNDS,
  };
}

/** 이번 클리어로 엔딩을 처음 보는지 */
export function justReachedEnding(before: RunState, after: RunState): boolean {
  return !before.cleared && after.cleared;
}
