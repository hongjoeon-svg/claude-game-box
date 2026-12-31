// =====================================================================
//  판정 / 점수 / 콤보 — 순수 함수 (테스트 대상)
// =====================================================================
import { CONFIG } from '../config';

export type Grade = 'kal' | 'good' | 'meh' | 'fail';

export interface Judgement {
  /** 부호 있는 오차 (cm). + = 정지선 지나침, − = 못 미침 */
  errorCm: number;
  /** 표시용 오차 (반올림한 절댓값 cm) */
  absCm: number;
  grade: Grade;
  /** 실패 이유 */
  side: 'over' | 'short' | 'exact';
}

type JudgeCfg = typeof CONFIG.judge;

/**
 * 오차 판정. tolScale < 1 이면 허용 오차 축소 (짧은 승강장)
 * 0~10cm 칼정차 / 11~50 좋음 / 51~150 아쉬움 / 그 이상 실패
 */
export function judge(errorM: number, tolScale = 1, cfg: JudgeCfg = CONFIG.judge): Judgement {
  const errorCm = errorM * 100;
  const absCm = Math.round(Math.abs(errorCm));
  const side = absCm === 0 ? 'exact' : errorCm > 0 ? 'over' : 'short';
  let grade: Grade;
  if (absCm <= Math.round(cfg.kalCm * tolScale)) grade = 'kal';
  else if (absCm <= Math.round(cfg.goodCm * tolScale)) grade = 'good';
  else if (absCm <= Math.round(cfg.mehCm * tolScale)) grade = 'meh';
  else grade = 'fail';
  return { errorCm, absCm, grade, side };
}

/** 콤보 배수 적용 전 기본 점수 */
export function basePoints(j: Judgement, tolScale = 1, cfg: JudgeCfg = CONFIG.judge): number {
  const p = cfg.points;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
  const k = Math.round(cfg.kalCm * tolScale);
  const g = Math.round(cfg.goodCm * tolScale);
  const m = Math.round(cfg.mehCm * tolScale);
  switch (j.grade) {
    case 'kal':
      return Math.round(lerp(p.kalMax, p.kalMin, k > 0 ? j.absCm / k : 0));
    case 'good':
      return Math.round(lerp(p.goodMax, p.goodMin, (j.absCm - k) / Math.max(1, g - k)));
    case 'meh':
      return Math.round(lerp(p.mehMax, p.mehMin, (j.absCm - g) / Math.max(1, m - g)));
    default:
      return 0;
  }
}

/** 칼정차 연속 횟수 → 점수 배수 */
export function comboMultiplier(combo: number, cfg: JudgeCfg = CONFIG.judge): number {
  if (combo < 2) return 1;
  return Math.min(cfg.comboMax, 1 + cfg.comboStep * (combo - 1));
}

export interface ScoreResult {
  points: number;
  combo: number;
  multiplier: number;
}

/** 이전 콤보에서 이번 판정을 반영 → 점수와 새 콤보 */
export function scoreStation(j: Judgement, prevCombo: number, tolScale = 1, cfg: JudgeCfg = CONFIG.judge): ScoreResult {
  const combo = j.grade === 'kal' ? prevCombo + 1 : 0;
  const multiplier = comboMultiplier(combo, cfg);
  return { points: Math.round(basePoints(j, tolScale, cfg) * multiplier), combo, multiplier };
}

export const GRADE_LABEL: Record<Grade, string> = {
  kal: '칼정차!',
  good: '좋음',
  meh: '아쉬움',
  fail: '실패',
};

export const GRADE_EMOJI: Record<Grade, string> = {
  kal: '🟩',
  good: '🟨',
  meh: '🟧',
  fail: '🟥',
};

export const GRADE_COLOR: Record<Grade, string> = {
  kal: '#ffd400',
  good: '#2bd47d',
  meh: '#ff9b3d',
  fail: '#ff4d5e',
};

export function failText(j: Judgement): string {
  return j.side === 'over' ? '정지선 초과' : '승강장 못 미침';
}

/** "12cm" / "1.8m" */
export function formatCm(absCm: number): string {
  if (absCm >= 1000) return `${(absCm / 100).toFixed(1)}m`;
  return `${absCm}cm`;
}
