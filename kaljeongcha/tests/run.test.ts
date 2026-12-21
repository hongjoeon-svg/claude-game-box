import { describe, expect, it } from 'vitest';
import { judge, scoreStation } from '../src/core/judge';
import { LineRun, averageCm, computeStars } from '../src/core/run';
import { LINES, stationSpeed } from '../src/data/lines';

function play(run: LineRun, m: number) {
  const j = judge(m, run.setupFor().tolScale);
  run.record(j, scoreStation(j, run.combo, run.setupFor().tolScale));
  run.advance();
}

describe('노선 데이터', () => {
  it('노선 3개, 역 8~10개, 이름 중복 없음', () => {
    expect(LINES.map((l) => l.name)).toEqual(['순환선', '강변선', '공항급행']);
    const all = LINES.flatMap((l) => l.stations.map((s) => s.name));
    expect(new Set(all).size).toBe(all.length);
    for (const l of LINES) {
      expect(l.stations.length).toBeGreaterThanOrEqual(8);
      expect(l.stations.length).toBeLessThanOrEqual(10);
    }
  });

  it('뒤 역으로 갈수록 빨라짐', () => {
    for (const l of LINES) {
      for (let i = 1; i < l.stations.length; i++) expect(stationSpeed(l, i)).toBeGreaterThanOrEqual(stationSpeed(l, i - 1));
      expect(stationSpeed(l, l.stations.length - 1)).toBeGreaterThan(stationSpeed(l, 0));
    }
  });

  it('변수가 물리/판정 값에 반영됨', () => {
    const run = new LineRun(LINES[2], 1);
    const last = run.setupFor(9); // 비 + 만원 + 짧은 승강장
    expect(last.brakeMult).toBeLessThan(1);
    expect(last.massMult).toBeGreaterThan(1);
    expect(last.tolScale).toBeLessThan(1);
    expect(run.setupFor(4).stumbleAtM).not.toBeNull();
    expect(run.setupFor(0).stumbleAtM).toBeNull();
  });
});

describe('노선 진행', () => {
  it('전부 칼정차 → 별 3개, 콤보 누적', () => {
    const run = new LineRun(LINES[0], 1);
    while (!run.finished) play(run, 0.03);
    const s = run.summary();
    expect(s.completed).toBe(true);
    expect(s.kalCount).toBe(8);
    expect(s.bestCombo).toBe(8);
    expect(s.stars).toBe(3);
    expect(s.avgCm).toBe(3);
  });

  it('실패 3번이면 운행 중지 (별 0)', () => {
    const run = new LineRun(LINES[0], 1);
    play(run, 5);
    play(run, -5);
    expect(run.finished).toBe(false);
    play(run, 3);
    expect(run.finished).toBe(true);
    expect(run.summary().stars).toBe(0);
  });

  it('광고 보고 다시 하기 → 실패 기록 취소', () => {
    const run = new LineRun(LINES[0], 1);
    play(run, 0);
    const comboBefore = run.combo;
    const j = judge(4);
    run.record(j, scoreStation(j, run.combo));
    expect(run.fails).toBe(1);
    run.undoLastFail(comboBefore);
    expect(run.fails).toBe(0);
    expect(run.combo).toBe(1);
    expect(run.records.length).toBe(1);
  });

  it('평균 오차는 실패 역을 상한값으로 계산', () => {
    expect(averageCm([{ grade: 'fail', absCm: 5000 } as never, { grade: 'kal', absCm: 0 } as never])).toBe(100);
    expect(computeStars(true, 20)).toBe(3);
    expect(computeStars(true, 21)).toBe(2);
    expect(computeStars(true, 51)).toBe(1);
    expect(computeStars(false, 0)).toBe(0);
  });
});
