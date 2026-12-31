// 날짜 → 그날의 5문제 결정 (서버 없이 모든 기기에서 같은 결과).
//
// 카테고리마다 문제 N개(≥60)를 "사이클" 단위로 한 바퀴씩 돈다.
//   day = EPOCH 부터 지난 날 수, cycle = floor(day / N), pos = day % N
//   그날 문제 = perm(cycle)[pos]
// - 한 사이클 안에서는 같은 문제가 두 번 나오지 않는다 (순열).
// - 사이클 경계에서 "이전 사이클 끝부분 문제가 다음 사이클 앞부분에 또 나오는" 걸 막기 위해,
//   다음 사이클 순열을 만들 때 각 문제가 놓일 수 있는 가장 이른 자리(release)를 제한한다:
//     이전 자리 p 인 문제는 새 자리 q ≥ p − (N − MIN_GAP) 에만 놓인다
//   → 두 번 나오는 간격 = N + q − p ≥ MIN_GAP (60일).
//   자리 q 에서 놓일 수 있는 문제 수 = min(N, q + N − MIN_GAP + 1) ≥ q + 1 이라 항상 채울 수 있다.
// - 그 안에서의 순서는 (카테고리, 사이클) 시드로 섞은 우선순위를 따른다.
//
// ⚠️ 문제 은행에 문제를 추가·삭제하면 N 이 바뀌어 이후 일정이 통째로 달라진다.
//    출시 후에는 README 의 "문제 추가 규칙"을 따를 것.

import { CATEGORY_ORDER, type CategoryId, type Question } from './types';
import { dayIndex } from './date';
import { rngFromString, seededShuffle } from './rng';

export const MIN_GAP_DAYS = 60;
export const SCHEDULE_SALT = 'daily-brain-v1';

export class Scheduler {
  private readonly ids = new Map<CategoryId, string[]>();
  private readonly byId = new Map<string, Question>();
  private readonly cycleCache = new Map<CategoryId, string[][]>();

  constructor(bank: readonly Question[]) {
    for (const cat of CATEGORY_ORDER) this.ids.set(cat, []);
    for (const q of bank) {
      if (this.byId.has(q.id)) throw new Error(`중복 문제 id: ${q.id}`);
      this.byId.set(q.id, q);
      this.ids.get(q.cat)?.push(q.id);
    }
    // JSON 안의 순서와 무관하게 id 순으로 고정
    for (const cat of CATEGORY_ORDER) {
      const list = this.ids.get(cat)!;
      list.sort();
      if (list.length === 0) throw new Error(`카테고리 ${cat} 에 문제가 없습니다`);
    }
  }

  categorySize(cat: CategoryId): number {
    return this.ids.get(cat)!.length;
  }

  question(id: string): Question | undefined {
    return this.byId.get(id);
  }

  /** cycle 번째 바퀴의 출제 순서 */
  cyclePermutation(cat: CategoryId, cycle: number): string[] {
    let cache = this.cycleCache.get(cat);
    if (!cache) {
      cache = [];
      this.cycleCache.set(cat, cache);
    }
    const ids = this.ids.get(cat)!;
    const n = ids.length;
    const slack = Math.max(0, n - MIN_GAP_DAYS);
    while (cache.length <= cycle) {
      const c = cache.length;
      const priority = seededShuffle(ids, rngFromString(`${SCHEDULE_SALT}|${cat}|${c}`));
      if (c === 0) {
        cache.push(priority);
        continue;
      }
      const prev = cache[c - 1];
      const release = new Map<string, number>();
      prev.forEach((id, p) => release.set(id, Math.max(0, p - slack)));
      const used = new Set<string>();
      const next: string[] = [];
      for (let q = 0; q < n; q++) {
        const pick = priority.find((id) => !used.has(id) && release.get(id)! <= q);
        if (pick === undefined) throw new Error('일정 생성 실패 (도달 불가)');
        used.add(pick);
        next.push(pick);
      }
      cache.push(next);
    }
    return cache[cycle];
  }

  /** day(EPOCH 기준 일수)의 cat 문제 id */
  questionIdForDay(cat: CategoryId, day: number): string {
    if (day < 0) throw new Error('EPOCH 이전 날짜에는 문제가 없습니다');
    const n = this.categorySize(cat);
    return this.cyclePermutation(cat, Math.floor(day / n))[day % n];
  }

  /** 그날의 5문제 (고정 순서). EPOCH 이전이면 null */
  questionsForDate(dateKey: string): Question[] | null {
    const day = dayIndex(dateKey);
    if (day < 0) return null;
    return CATEGORY_ORDER.map((cat) => this.byId.get(this.questionIdForDay(cat, day))!);
  }
}

/** 화면에 보여 줄 선택지 순서 — 날짜+문제 시드라 모두 같은 순서를 본다 */
export function displayChoices(q: Question, dateKey: string): string[] {
  return seededShuffle(q.choices, rngFromString(`${dateKey}|${q.id}|choices`));
}

/** 50:50 힌트 — 지울 오답 2개 (모두 같은 오답이 지워지도록 시드 고정) */
export function hintRemovals(q: Question, dateKey: string): string[] {
  const wrong = q.choices.filter((c) => c !== q.answer);
  if (wrong.length < 3) return [];
  return seededShuffle(wrong, rngFromString(`${dateKey}|${q.id}|hint`)).slice(0, 2);
}
