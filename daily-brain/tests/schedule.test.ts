import { describe, expect, it } from 'vitest';
import bank from '../src/data/questions.json';
import { displayChoices, hintRemovals, MIN_GAP_DAYS, Scheduler } from '../src/core/schedule';
import { addDays, EPOCH_DATE } from '../src/core/date';
import { CATEGORY_ORDER, type Question } from '../src/core/types';

const questions = bank as Question[];

describe('문제 은행', () => {
  it(`카테고리마다 ${MIN_GAP_DAYS}문제 이상, 전체 300문제 이상`, () => {
    const s = new Scheduler(questions);
    for (const c of CATEGORY_ORDER) expect(s.categorySize(c)).toBeGreaterThanOrEqual(MIN_GAP_DAYS);
    expect(questions.length).toBeGreaterThanOrEqual(300);
  });
});

describe('날짜 시드 출제', () => {
  const s = new Scheduler(questions);

  it('같은 날짜 → 언제나 같은 5문제, 고정 카테고리 순서', () => {
    const a = s.questionsForDate('2027-01-01')!;
    const b = new Scheduler([...questions].reverse()).questionsForDate('2027-01-01')!; // JSON 순서와 무관
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id));
    expect(a.map((q) => q.cat)).toEqual([...CATEGORY_ORDER]);
  });

  it('EPOCH 이전에는 문제가 없음', () => {
    expect(s.questionsForDate(addDays(EPOCH_DATE, -1))).toBeNull();
  });

  it(`5년 동안 어떤 문제도 ${MIN_GAP_DAYS}일 안에 다시 나오지 않음`, () => {
    const lastSeen = new Map<string, number>();
    let minGap = Infinity;
    const days = 365 * 5;
    for (let d = 0; d < days; d++) {
      for (const q of s.questionsForDate(addDays(EPOCH_DATE, d))!) {
        const prev = lastSeen.get(q.id);
        if (prev !== undefined) minGap = Math.min(minGap, d - prev);
        lastSeen.set(q.id, d);
      }
    }
    expect(minGap).toBeGreaterThanOrEqual(MIN_GAP_DAYS);
  });

  it('한 바퀴 안에서는 카테고리의 모든 문제가 정확히 한 번씩', () => {
    for (const c of CATEGORY_ORDER) {
      const n = s.categorySize(c);
      for (const cycle of [0, 1, 5]) {
        const perm = s.cyclePermutation(c, cycle);
        expect(new Set(perm).size).toBe(n);
      }
    }
  });

  it('선택지 순서·힌트는 날짜 시드로 고정, 정답은 지우지 않음', () => {
    const q = s.questionsForDate('2027-01-01')![1];
    expect(displayChoices(q, '2027-01-01')).toEqual(displayChoices(q, '2027-01-01'));
    expect([...displayChoices(q, '2027-01-01')].sort()).toEqual([...q.choices].sort());
    const rm = hintRemovals(q, '2027-01-01');
    expect(rm).toHaveLength(2);
    expect(rm).not.toContain(q.answer);
  });

  it('정답 위치가 한쪽으로 쏠리지 않음 (4지선다 1년치)', () => {
    const pos = [0, 0, 0, 0];
    for (let d = 0; d < 365; d++) {
      const day = addDays(EPOCH_DATE, d);
      for (const q of s.questionsForDate(day)!) {
        if (q.choices.length !== 4) continue;
        pos[displayChoices(q, day).indexOf(q.answer)]++;
      }
    }
    for (const p of pos) expect(p).toBeGreaterThan(200); // 약 365 기대
  });
});
