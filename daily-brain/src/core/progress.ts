// 스트릭·통계 계산 (순수 함수 — 저장 형식과 분리해서 테스트)

import { addDays } from './date';
import { CATEGORY_ORDER, type CategoryId, type DayResult } from './types';
import { correctCount } from './scoring';

/** 오늘 또는 어제까지 이어진 연속 플레이 일수. 오늘 안 풀었어도 어제까지 이어졌으면 유지 */
export function currentStreak(played: ReadonlySet<string>, today: string): number {
  let day = played.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (played.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function bestStreak(played: ReadonlySet<string>): number {
  let best = 0;
  for (const d of played) {
    if (played.has(addDays(d, -1))) continue; // 연속 구간의 시작만 센다
    let n = 0;
    let day = d;
    while (played.has(day)) {
      n++;
      day = addDays(day, 1);
    }
    best = Math.max(best, n);
  }
  return best;
}

export interface CategoryStat {
  cat: CategoryId;
  correct: number;
  total: number;
  rate: number; // 0~1
}

export interface Stats {
  daysPlayed: number;
  avgScore: number;
  bestScore: number;
  perfectDays: number;
  /** 정답 개수(0~5)별 날 수 */
  distribution: number[];
  categories: CategoryStat[];
}

export function computeStats(results: readonly DayResult[]): Stats {
  const distribution = [0, 0, 0, 0, 0, 0];
  const per = new Map<CategoryId, { correct: number; total: number }>();
  for (const c of CATEGORY_ORDER) per.set(c, { correct: 0, total: 0 });
  let sum = 0;
  let best = 0;
  for (const r of results) {
    sum += r.score;
    best = Math.max(best, r.score);
    const cc = correctCount(r);
    distribution[Math.min(5, cc)]++;
    for (const a of r.answers) {
      const s = per.get(a.cat);
      if (!s) continue;
      s.total++;
      if (a.correct) s.correct++;
    }
  }
  return {
    daysPlayed: results.length,
    avgScore: results.length ? Math.round(sum / results.length) : 0,
    bestScore: best,
    perfectDays: distribution[5],
    distribution,
    categories: CATEGORY_ORDER.map((cat) => {
      const s = per.get(cat)!;
      return { cat, ...s, rate: s.total ? s.correct / s.total : 0 };
    }),
  };
}
