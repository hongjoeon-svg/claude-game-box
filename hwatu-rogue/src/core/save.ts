// 이어하기용 저장 형식. 함수(부적 효과)는 저장할 수 없으므로 판 상태에서 modifiers 를 빼고 저장하고,
// 불러올 때 런의 부적·보스로 다시 붙임.
import type { BossId } from './bosses';
import type { RoundState } from './round';
import { roundModifiers, type RunState } from './run';
import type { ShopState } from './shop';

export const SAVE_VERSION = 1;

export type SavedRound = Omit<RoundState, 'modifiers'> & { boss: BossId | null };

export interface SaveGame {
  run: RunState;
  /** 판 도중이면 'round', 상점에 있으면 'shop' */
  phase: 'round' | 'shop';
  round?: SavedRound;
  shop?: ShopState;
}

export function toSavedRound(state: RoundState, boss: BossId | null): SavedRound {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { modifiers: _m, ...rest } = state;
  return { ...structuredClone(rest), boss };
}

export function fromSavedRound(saved: SavedRound, run: RunState): { state: RoundState; boss: BossId | null } {
  const { boss, ...rest } = saved;
  return { state: { ...structuredClone(rest), modifiers: roundModifiers(run, boss) }, boss };
}

/** 저장 데이터가 쓸 만한지 최소한으로 검사 (깨진 데이터로 게임이 멈추지 않게) */
export function isValidSave(data: unknown): data is SaveGame {
  const d = data as SaveGame | null;
  if (!d || typeof d !== 'object' || !d.run || !Array.isArray(d.run.deck)) return false;
  if (d.phase === 'round') return !!d.round && Array.isArray(d.round.hand);
  if (d.phase === 'shop') return !!d.shop && Array.isArray(d.shop.items);
  return false;
}
