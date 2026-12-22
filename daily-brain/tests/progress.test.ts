import { describe, expect, it } from 'vitest';
import { bestStreak, computeStats, currentStreak } from '../src/core/progress';
import { buildShareText } from '../src/core/share';
import { pointsFor, MAX_SCORE } from '../src/core/scoring';
import { QuizSession } from '../src/game/session';
import { parseSave } from '../src/game/save';
import type { DayResult, Question } from '../src/core/types';

const set = (...d: string[]) => new Set(d);

describe('스트릭', () => {
  it('오늘까지 연속', () => {
    expect(currentStreak(set('2027-01-01', '2027-01-02', '2027-01-03'), '2027-01-03')).toBe(3);
  });
  it('오늘 아직 안 풀었어도 어제까지 이어졌으면 유지', () => {
    expect(currentStreak(set('2027-01-01', '2027-01-02'), '2027-01-03')).toBe(2);
  });
  it('하루 빠지면 끊김', () => {
    expect(currentStreak(set('2027-01-01'), '2027-01-03')).toBe(0);
  });
  it('최고 연속 기록 (월말·연말 걸쳐도)', () => {
    expect(bestStreak(set('2026-12-30', '2026-12-31', '2027-01-01', '2027-01-05'))).toBe(3);
    expect(bestStreak(set())).toBe(0);
  });
});

const qs: Question[] = ['spelling', 'general', 'calc', 'chosung', 'bonus'].map((cat, i) => ({
  id: `x-00${i}`,
  cat: cat as Question['cat'],
  q: 'q',
  choices: ['정답', '오답'],
  answer: '정답',
  explain: '해설',
}));

describe('한 판 진행', () => {
  it('점수: 빨리 맞힐수록 높고, 오답·시간 초과는 0점', () => {
    expect(pointsFor(true, 0)).toBe(200);
    expect(pointsFor(true, 10_000)).toBe(125);
    expect(pointsFor(true, 20_000)).toBe(50);
    expect(pointsFor(false, 1_000)).toBe(0);
    expect(MAX_SCORE).toBe(1000);
  });

  it('재접속해도 타이머는 실제 시각 기준으로 흘러감', () => {
    const s = QuizSession.fresh('2027-01-01', 'daily', qs);
    s.startQuestion(1_000);
    // 앱을 닫았다가 다시 열어 같은 상태로 복원
    const restored = new QuizSession('2027-01-01', 'daily', qs, JSON.parse(JSON.stringify(s.state)));
    restored.startQuestion(9_000); // 이미 시작된 문제 → 시작 시각 유지
    expect(restored.remainingMs(9_000)).toBe(12_000);
    expect(restored.timedOut(21_000)).toBe(true);
  });

  it('광고 보는 동안은 시간이 멈춤', () => {
    const s = QuizSession.fresh('2027-01-01', 'daily', qs);
    s.startQuestion(0);
    s.addPause(5_000);
    expect(s.remainingMs(10_000)).toBe(15_000);
  });

  it('5문제를 풀면 결과 생성', () => {
    const s = QuizSession.fresh('2027-01-01', 'daily', qs);
    let t = 0;
    for (let i = 0; i < 5; i++) {
      s.startQuestion(t);
      t += 4_000;
      s.answer(i === 2 ? '오답' : i === 4 ? null : '정답', t);
    }
    expect(s.done).toBe(true);
    const r = s.result(t);
    expect(r.answers.map((a) => a.correct)).toEqual([true, true, false, true, false]);
    expect(r.puzzle).toBe(32);
    expect(r.totalMs).toBe(4_000 * 4 + 20_000);
  });
});

describe('공유 텍스트', () => {
  const r: DayResult = {
    date: '2027-04-02',
    puzzle: 123,
    answers: [true, true, false, true, true].map((c, i) => ({
      qid: `q${i}`,
      cat: 'general',
      correct: c,
      picked: c ? '비밀정답' : '비밀오답',
      timeMs: 9_400,
      points: c ? 150 : 0,
      hint: false,
    })),
    score: 600,
    totalMs: 47_000,
    finishedAt: 0,
  };

  it('요청한 형식 그대로', () => {
    expect(buildShareText(r, { streak: 12 })).toBe('뇌풀기 #123 🧠 4/5\n🟩🟩🟥🟩🟩\n⏱ 47초 | 🔥 12일 연속');
  });
  it('정답·선택지 내용은 절대 포함하지 않음', () => {
    const t = buildShareText(r, { streak: 1 });
    expect(t).not.toContain('비밀');
  });
  it('복습 결과는 스트릭 없이 (복습) 표시', () => {
    expect(buildShareText(r, { streak: 12, archive: true })).toBe('뇌풀기 #123 (복습) 🧠 4/5\n🟩🟩🟥🟩🟩\n⏱ 47초');
  });
});

describe('통계·저장', () => {
  it('카테고리별 정답률', () => {
    const st = computeStats([
      { date: 'a', puzzle: 1, score: 400, totalMs: 0, finishedAt: 0, answers: [{ qid: '1', cat: 'calc', correct: true, picked: 'x', timeMs: 1, points: 200, hint: false }, { qid: '2', cat: 'calc', correct: false, picked: 'y', timeMs: 1, points: 0, hint: false }] },
    ]);
    expect(st.categories.find((c) => c.cat === 'calc')!.rate).toBe(0.5);
    expect(st.avgScore).toBe(400);
  });
  it('깨진 저장 데이터도 기본값으로 복구', () => {
    expect(parseSave('{oops').daily).toEqual({});
    expect(parseSave(JSON.stringify({ settings: { sound: false } })).settings.notifyTime).toBe('08:30');
  });
});
