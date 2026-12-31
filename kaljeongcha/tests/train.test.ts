import { describe, expect, it } from 'vitest';
import { approachDistance, createTrain, stepTrain, type TrainParams } from '../src/core/train';

const P: TrainParams = {
  maxBrakeDecel: 2.6,
  brakeRampUp: 1000, // 즉시 100%
  brakeRampDown: 1000,
  brakeCurve: 1,
  coastDecel: 0,
  lowSpeedDragBelow: 0,
  lowSpeedDrag: 0,
  brakeMult: 1,
  massMult: 1,
};

function runUntilStop(p: TrainParams, v0: number, dt: number, brakeFor = Infinity) {
  const s = createTrain(-500, v0);
  let t = 0;
  while (!s.stopped && t < 600) {
    stepTrain(s, t < brakeFor, p, dt);
    t += dt;
  }
  return s;
}

describe('열차 물리', () => {
  it('브레이크 100% 유지 → 제동거리 = v²/2a', () => {
    const s = runUntilStop(P, 20, 1 / 120);
    expect(Math.abs(s.x + 500 - (20 * 20) / (2 * 2.6))).toBeLessThan(0.15);
    expect(s.v).toBe(0);
  });

  it('프레임 간격이 달라도 정차 위치가 거의 같음', () => {
    const p = { ...P, brakeRampUp: 2, brakeRampDown: 3.5, brakeCurve: 1.7 };
    const a = runUntilStop(p, 16, 1 / 120);
    const b = runUntilStop(p, 16, 1 / 240);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.02);
  });

  it('손 떼면 감속 없음 (coastDecel 0)', () => {
    const s = createTrain(-100, 15);
    for (let i = 0; i < 120; i++) stepTrain(s, false, P, 1 / 120);
    expect(s.v).toBe(15);
    expect(s.x).toBeCloseTo(-100 + 15, 5);
  });

  it('짧게 톡 누르면 아주 조금만 감속 (곡선 > 1)', () => {
    const p = { ...P, brakeRampUp: 2, brakeRampDown: 3.5, brakeCurve: 1.7 };
    const s = createTrain(-100, 15);
    for (let i = 0; i < 12; i++) stepTrain(s, true, p, 1 / 120); // 0.1초
    for (let i = 0; i < 120; i++) stepTrain(s, false, p, 1 / 120);
    expect(15 - s.v).toBeGreaterThan(0);
    expect(15 - s.v).toBeLessThan(0.05);
  });

  it('비(제동력↓)·만원(무게↑)이면 제동거리가 늘어남', () => {
    const base = runUntilStop(P, 20, 1 / 120).x;
    const rain = runUntilStop({ ...P, brakeMult: 0.75 }, 20, 1 / 120).x;
    const crowd = runUntilStop({ ...P, massMult: 1.3 }, 20, 1 / 120).x;
    expect(rain).toBeGreaterThan(base);
    expect(crowd).toBeGreaterThan(base);
  });

  it('저속 저항이 있으면 기어가다 결국 멈춤', () => {
    const p = { ...P, lowSpeedDragBelow: 1, lowSpeedDrag: 0.3 };
    const s = runUntilStop(p, 0.8, 1 / 120, 0);
    expect(s.stopped).toBe(true);
  });

  it('시작 거리는 제동거리보다 김', () => {
    const d = approachDistance(16.7, { ...P, brakeCurve: 1.7 }, 0.7, 2.6);
    expect(d).toBeGreaterThan((16.7 * 16.7) / (2 * 2.6));
  });
});
