import { describe, expect, it } from 'vitest';
import { GOOD_WEIGHT, Judge, gradeFor } from './Judge';
import { judgePoints, newChart, releasePairs } from './chart';
import { computeCalibration, median } from './calibrate';

const W = { perfect: 0.045, good: 0.1 };
const idx = (ev: { index: number }[]) => ev.map((e) => e.index);

describe('Judge', () => {
  it('윈도우 경계값', () => {
    const j = new Judge([1, 2, 3, 4], W);
    expect(j.tap(1.045)).toMatchObject({ kind: 'hit', index: 0, grade: 'perfect' });
    expect(j.tap(1.954)).toMatchObject({ kind: 'hit', index: 1, grade: 'good' });
    expect(j.tap(3.1)).toMatchObject({ kind: 'hit', index: 2, grade: 'good' });
    expect(j.tap(3.9)).toMatchObject({ kind: 'hit', index: 3, grade: 'good' });
    expect(j.finished).toBe(true);
  });

  it('윈도우 밖 탭은 빈 탭, 노트를 소모하지 않음', () => {
    const j = new Judge([1], W);
    expect(j.tap(0.85).kind).toBe('empty');
    expect(j.tap(1.0)).toMatchObject({ kind: 'hit', grade: 'perfect' });
    expect(j.tap(1.01).kind).toBe('empty'); // 같은 노트 중복 탭
    expect(j.stats().empty).toBe(2);
  });

  it('지나간 노트는 miss, 한 번만 보고', () => {
    const j = new Judge([1, 1.25, 2], W);
    expect(idx(j.update(1.05))).toEqual([]);
    expect(idx(j.update(1.11))).toEqual([0]);
    expect(idx(j.update(1.2))).toEqual([]);
    expect(j.tap(1.27)).toMatchObject({ index: 1, grade: 'perfect' });
    expect(idx(j.update(5))).toEqual([2]);
    expect(idx(j.update(6))).toEqual([]);
    const s = j.stats();
    expect([s.perfect, s.good, s.miss]).toEqual([1, 0, 2]);
  });

  it('8분음표 연타(250ms 간격)에서 가장 가까운 노트를 잡음', () => {
    const j = new Judge([1, 1.25, 1.5], W);
    expect(j.tap(1.2)).toMatchObject({ index: 1, grade: 'good' });
    // 앞 노트(1.0)는 아직 판정 안 됨 → 나중에 miss
    expect(idx(j.update(1.3))).toEqual([0]);
    expect(j.tap(1.49)).toMatchObject({ index: 2, grade: 'perfect' });
  });

  it('늦게 도착한 입력이 자동 miss된 노트를 되살림', () => {
    const j = new Judge([1, 2], W);
    expect(idx(j.update(1.2))).toEqual([0]); // 프레임 루프가 먼저 miss 처리
    expect(j.tap(1.01)).toMatchObject({ kind: 'hit', index: 0, grade: 'perfect', revived: true });
    expect(j.tap(1.02).kind).toBe('empty'); // 되살린 노트는 다시 못 침
    expect(idx(j.update(1.5))).toEqual([]);
    expect(j.stats().miss).toBe(0);
  });

  it('통계: 평균 오차와 정확도', () => {
    const j = new Judge([1, 2, 3, 4], W);
    j.tap(1.02);
    j.tap(2.04);
    j.tap(3.06);
    j.update(10);
    const s = j.stats();
    expect(s.meanDelta).toBeCloseTo(0.04, 6);
    expect(s.accuracy).toBeCloseTo((2 + GOOD_WEIGHT) / 4, 6);
  });
});

describe('Judge 홀드', () => {
  // 누름 1.0 → 뗌 2.0 (인덱스 1), 그 뒤 탭 3.0
  const make = () => new Judge([1, 2, 3], W, [-1, 0, -1]);

  it('끝까지 누르면 끝 시각에 perfect로 완료', () => {
    const j = make();
    expect(j.tap(1.01)).toMatchObject({ kind: 'hit', index: 0, hold: 1 });
    expect(j.holding).toBe(true);
    expect(j.update(1.9)).toEqual([]);
    expect(j.update(2.0)).toEqual([{ index: 1, grade: 'perfect', kind: 'release' }]);
    expect(j.release(2.3)).toEqual([]); // 늦게 떼도 상관없음
    expect(j.tap(3)).toMatchObject({ index: 2, grade: 'perfect' });
    expect(j.stats().perfect).toBe(3);
  });

  it('일찍 떼면 miss, 윈도우 안이면 perfect/good', () => {
    let j = make();
    j.tap(1);
    expect(j.release(1.5)).toEqual([{ index: 1, pressIndex: 0, grade: 'miss', delta: null }]);
    expect(j.holding).toBe(false);
    j = make();
    j.tap(1);
    expect(j.release(1.93)).toMatchObject([{ grade: 'good' }]);
    j = make();
    j.tap(1);
    expect(j.release(1.97)).toMatchObject([{ grade: 'perfect' }]);
  });

  it('뗌 시점은 탭으로 칠 수 없음', () => {
    const j = make();
    j.update(1.2); // 누름 놓침 → 뗌도 함께 miss
    expect(j.tap(2.0).kind).toBe('empty');
    expect(j.stats().miss).toBe(2);
  });

  it('누름을 늦게 받은 경우 뗌도 되살아남', () => {
    const j = make();
    const ev = j.update(1.2);
    expect(ev.map((e) => e.kind)).toEqual(['press', 'release']);
    expect(j.tap(1.02)).toMatchObject({ revived: true, hold: 1 });
    expect(j.holding).toBe(true);
    expect(j.update(2.01)).toEqual([{ index: 1, grade: 'perfect', kind: 'release' }]);
    expect(j.stats().miss).toBe(0);
  });

  it('평균 오차는 누름만으로 계산', () => {
    const j = make();
    j.tap(1.03);
    j.release(1.95);
    j.tap(3.03);
    expect(j.stats().meanDelta).toBeCloseTo(0.03, 6);
  });

  it('채보 → 판정 시점 (double 2개, hold 누름+뗌)', () => {
    const c = newChart();
    c.notes = [
      { beat: 2, type: 'hold', len: 2 },
      { beat: 4, type: 'tap' },
      { beat: 6, type: 'double', gap: 0.5 },
    ];
    const pts = judgePoints(c);
    expect(pts.map((p) => [p.beat, p.kind])).toEqual([
      [2, 'press'],
      [4, 'release'],
      [4, 'press'],
      [6, 'press'],
      [6.5, 'press'],
    ]);
    expect(releasePairs(pts)).toEqual([-1, 0, -1, -1, -1]);
  });

  it('평가 기준', () => {
    expect(gradeFor(1)).toBe('S');
    expect(gradeFor(0.93)).toBe('S');
    expect(gradeFor(0.85)).toBe('A');
    expect(gradeFor(0.6)).toBe('B');
    expect(gradeFor(0.2)).toBe('C');
  });
});

describe('calibration', () => {
  it('중앙값', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it('이상치를 걸러낸 오프셋', () => {
    const d = [0.04, 0.042, 0.038, 0.045, 0.035, 0.041, 0.039, 0.044, 0.043, 0.25, -0.2];
    const r = computeCalibration(d);
    expect(r.ok).toBe(true);
    expect(r.used).toBe(9);
    expect(r.offset).toBeCloseTo(0.041, 3);
  });
  it('탭이 너무 적으면 실패', () => {
    expect(computeCalibration([0.01, 0.02]).ok).toBe(false);
  });
});

