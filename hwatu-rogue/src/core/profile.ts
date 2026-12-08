// 런을 넘어서 남는 기록: 최고 기록, 도감(본 부적·완성한 족보·쓰러뜨린 보스), 해금.
import type { BossId } from './bosses';
import type { RelicId } from './relics';
import type { YakuId } from './types';

export interface Profile {
  version: 1;
  runs: number;
  wins: number;
  /** 가장 멀리 간 판 (클리어한 판 수) */
  bestRound: number;
  /** 한 판 최고 점수 */
  bestScore: number;
  /** 한 번이라도 산 부적 */
  seenRelics: RelicId[];
  /** 한 번이라도 완성한 족보 */
  seenYaku: YakuId[];
  bossesBeaten: BossId[];
  /** 설정 (기록과 같이 저장) */
  settings: Settings;
  /** 첫 판 튜토리얼을 봤는지 */
  tutorialSeen: boolean;
}

export interface Settings {
  sfx: boolean;
  music: boolean;
  haptics: boolean;
}

export const DEFAULT_PROFILE: Readonly<Profile> = {
  version: 1,
  runs: 0,
  wins: 0,
  bestRound: 0,
  bestScore: 0,
  seenRelics: [],
  seenYaku: [],
  bossesBeaten: [],
  settings: { sfx: true, music: true, haptics: true },
  tutorialSeen: false,
};

/** 첫 엔딩을 보면 해금되는 부적 (그 전에는 상점에 안 나옴) */
export const UNLOCK_ON_WIN: readonly RelicId[] = ['multi_yaku', 'big_hand', 'extra_turn'];

export function lockedRelics(p: Profile): RelicId[] {
  return p.wins > 0 ? [] : [...UNLOCK_ON_WIN];
}

const addUnique = <T>(list: readonly T[], items: readonly T[]) => [...list, ...items.filter((i) => !list.includes(i))];

export function noteRunStart(p: Profile): Profile {
  return { ...p, runs: p.runs + 1 };
}

export function noteRelic(p: Profile, id: RelicId): Profile {
  return { ...p, seenRelics: addUnique(p.seenRelics, [id]) };
}

/** 판이 끝났을 때 (클리어든 실패든) */
export function noteRound(
  p: Profile,
  info: { score: number; yaku: readonly YakuId[]; roundsCleared: number; bossBeaten?: BossId | null },
): Profile {
  return {
    ...p,
    bestScore: Math.max(p.bestScore, info.score),
    bestRound: Math.max(p.bestRound, info.roundsCleared),
    seenYaku: addUnique(p.seenYaku, info.yaku),
    bossesBeaten: info.bossBeaten ? addUnique(p.bossesBeaten, [info.bossBeaten]) : p.bossesBeaten,
  };
}

/** 엔딩. 새로 해금된 부적 목록도 돌려줌 */
export function noteWin(p: Profile): { profile: Profile; unlocked: RelicId[] } {
  const unlocked = p.wins === 0 ? [...UNLOCK_ON_WIN] : [];
  return { profile: { ...p, wins: p.wins + 1 }, unlocked };
}
