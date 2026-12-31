// 점수: 정답이면 기본 50점 + 남은 시간 비례 최대 150점 → 문제당 최대 200점, 하루 최대 1000점.

import type { AnswerRecord, DayResult } from './types';

export const TIME_LIMIT_MS = 20_000;
export const BASE_POINTS = 50;
export const TIME_POINTS = 150;
export const MAX_PER_QUESTION = BASE_POINTS + TIME_POINTS;
export const QUESTIONS_PER_DAY = 5;
export const MAX_SCORE = MAX_PER_QUESTION * QUESTIONS_PER_DAY;

export function pointsFor(correct: boolean, elapsedMs: number): number {
  if (!correct) return 0;
  const remaining = Math.max(0, Math.min(TIME_LIMIT_MS, TIME_LIMIT_MS - elapsedMs));
  return BASE_POINTS + Math.round((TIME_POINTS * remaining) / TIME_LIMIT_MS);
}

export function correctCount(r: { answers: AnswerRecord[] }): number {
  return r.answers.filter((a) => a.correct).length;
}

export function totalSeconds(r: DayResult): number {
  return Math.round(r.totalMs / 1000);
}

/** 정답 수에 따른 직급 칭호 (결과 도장 문구) */
export function rankTitle(correct: number): { title: string; stamp: string } {
  switch (correct) {
    case 5:
      return { title: '사장님도 감탄한 두뇌', stamp: '최종 결재' };
    case 4:
      return { title: '부장급 두뇌 회전', stamp: '승인' };
    case 3:
      return { title: '과장급 순발력', stamp: '검토 완료' };
    case 2:
      return { title: '대리급 워밍업', stamp: '보완 요청' };
    case 1:
      return { title: '신입사원 적응 중', stamp: '재검토' };
    default:
      return { title: '아직 출근 전 두뇌', stamp: '반려' };
  }
}
