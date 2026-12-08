// 밸런스 수치는 전부 여기서 조정합니다.
import type { CardKind, YakuId } from './types';

/** 먹은 카드 한 장당 칩. 피는 장수만큼 곱함 (쌍피 = 6) */
export const CARD_CHIPS: Record<CardKind, number> = {
  gwang: 20,
  yeol: 10,
  tti: 10,
  pi: 3,
};

/** 배율 시작값. 족보 점수가 여기에 더해짐 */
export const BASE_MULT = 1;

/** 족보 강화권 1레벨당 보너스 (레벨 1 = 강화 없음) */
export const YAKU_LEVEL_BONUS: Record<YakuId, { chips: number; mult: number }> = {
  gwang: { chips: 30, mult: 2 },
  godori: { chips: 25, mult: 2 },
  hongdan: { chips: 20, mult: 2 },
  cheongdan: { chips: 20, mult: 2 },
  chodan: { chips: 20, mult: 2 },
  yeol: { chips: 15, mult: 1 },
  tti: { chips: 15, mult: 1 },
  pi: { chips: 10, mult: 1 },
};

/** 특수 패·국진 배정을 전부 시도할 최대 경우의 수. 넘으면 하나씩 좋은 쪽을 고르는 방식으로 전환 */
export const MAX_ASSIGNMENT_COMBOS = 4096;

/**
 * 판별 목표 점수 (1판부터). 3·6·8판은 보스판이라 오르는 폭을 줄여 둠.
 * 기준: 런 시뮬레이션(npm run sim:run)에서 단순한 봇이
 *   1판 탈락 ≈4%, 3판(첫 보스)까지 ≈80%, 평균 4판, 엔딩 ≈8%.
 *   사람은 짝 고르기·스톱 판단·상점 선택을 훨씬 잘하므로 실제로는 더 쉬움.
 */
export const ROUND_TARGETS = [55, 80, 100, 140, 180, 220, 290, 360];

export function targetForRound(roundIndex: number): number {
  const last = ROUND_TARGETS[ROUND_TARGETS.length - 1];
  return roundIndex < ROUND_TARGETS.length
    ? ROUND_TARGETS[roundIndex]
    : Math.round(last * Math.pow(1.35, roundIndex - ROUND_TARGETS.length + 1));
}
