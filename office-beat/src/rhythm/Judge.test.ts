import { describe, expect, it } from 'vitest';
import { Judge } from './Judge';
import { computeCalibration, median } from './calibrate';
import { beatToSec, parseChart } from './chart';
import stampRaw from '../../stages/stamp.json';

const W = { perfect: 0.045, good: 0.1 };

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
    expect(j.update(1.05)).toEqual([]);
    expect(j.update(1.11)).toEqual([0]);
    expect(j.update(1.2)).toEqual([]);
    expect(j.tap(1.27)).toMatchObject({ index: 1, grade: 'perfect' });
    expect(j.update(5)).toEqual([2]);
    expect(j.update(6)).toEqual([]);
    const s = j.stats();
    expect([s.perfect, s.good, s.miss]).toEqual([1, 0, 2]);
  });

  it('8분음표 연타(250ms 간격)에서 가장 가까운 노트를 잡음', () => {
    const j = new Judge([1, 1.25, 1.5], W);
    expect(j.tap(1.2)).toMatchObject({ index: 1, grade: 'good' });
    // 앞 노트(1.0)는 아직 판정 안 됨 → 나중에 miss
    expect(j.update(1.3)).toEqual([0]);
    expect(j.tap(1.49)).toMatchObject({ index: 2, grade: 'perfect' });
  });

  it('늦게 도착한 입력이 자동 miss된 노트를 되살림', () => {
    const j = new Judge([1, 2], W);
    expect(j.update(1.2)).toEqual([0]); // 프레임 루프가 먼저 miss 처리
    expect(j.tap(1.01)).toMatchObject({ kind: 'hit', index: 0, grade: 'perfect', revived: true });
    expect(j.tap(1.02).kind).toBe('empty'); // 되살린 노트는 다시 못 침
    expect(j.update(1.5)).toEqual([]);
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
    expect(s.accuracy).toBeCloseTo((2 + 0.5) / 4, 6);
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

describe('chart', () => {
  it('stamp.json이 유효하고 노트가 곡 안에 있음', () => {
    const c = parseChart(stampRaw);
    expect(c.notes.length).toBeGreaterThan(20);
    for (const n of c.notes) expect(n.beat).toBeLessThan(c.lengthBeats);
    expect(beatToSec(c, 8)).toBeCloseTo(4, 6);
  });
  it('잘못된 채보는 읽기 쉬운 오류', () => {
    expect(() => parseChart({ id: 'x', title: 'x', bpm: 0 })).toThrow(/bpm/);
  });
});
