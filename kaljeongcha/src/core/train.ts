// =====================================================================
//  열차 물리 — DOM/Canvas 없음 (테스트 대상)
//  x: 열차 앞머리 위치(m). 정지선 = 0. 음수 = 정지선 전, 양수 = 지나침
// =====================================================================

export interface TrainParams {
  maxBrakeDecel: number;
  brakeRampUp: number;
  brakeRampDown: number;
  brakeCurve: number;
  coastDecel: number;
  lowSpeedDragBelow: number;
  lowSpeedDrag: number;
  /** 비: 제동력 배수 (1 = 정상, 0.75 = 25% 약함) */
  brakeMult: number;
  /** 만원: 무게 배수 (1.3 = 30% 무거움 → 감속 ÷1.3) */
  massMult: number;
}

export interface TrainState {
  x: number;
  v: number;
  /** 브레이크량 0~1 */
  brake: number;
  /** 지금 걸리는 감속도 (m/s², 표시용) */
  decel: number;
  stopped: boolean;
  /** 주행 시간 */
  t: number;
}

export function createTrain(x: number, v: number): TrainState {
  return { x, v, brake: 0, decel: 0, stopped: v <= 0, t: 0 };
}

/** 지금 브레이크량에서의 감속도 */
export function decelAt(brake: number, v: number, p: TrainParams): number {
  let d = (p.maxBrakeDecel * Math.pow(brake, p.brakeCurve) * p.brakeMult) / p.massMult + p.coastDecel;
  if (v < p.lowSpeedDragBelow) d += p.lowSpeedDrag;
  return d;
}

/** dt 초만큼 진행. 정차하면 true 를 한 번 돌려줌 */
export function stepTrain(s: TrainState, braking: boolean, p: TrainParams, dt: number): boolean {
  if (s.stopped) return false;
  const b0 = s.brake;
  s.brake = braking ? Math.min(1, s.brake + p.brakeRampUp * dt) : Math.max(0, s.brake - p.brakeRampDown * dt);
  // 스텝 앞/뒤 브레이크량의 평균 감속 (사다리꼴) → 계산 간격에 덜 민감
  const d = (decelAt(b0, s.v, p) + decelAt(s.brake, s.v, p)) / 2;
  s.decel = d;
  s.t += dt;
  const nv = s.v - d * dt;
  if (nv <= 0) {
    // 이 스텝 안에서 정확히 멈춘 지점까지만 이동 (프레임에 따라 오차가 달라지지 않게)
    if (d > 0) s.x += (s.v * s.v) / (2 * d);
    s.v = 0;
    s.stopped = true;
    return true;
  }
  s.x += ((s.v + nv) / 2) * dt;
  s.v = nv;
  return false;
}

/** 시작 거리: 기준 브레이크로 딱 멈출 거리 + 여유 주행 */
export function approachDistance(v0: number, p: TrainParams, nominalBrakeRatio: number, leadTime: number): number {
  const a = (p.maxBrakeDecel * Math.pow(nominalBrakeRatio, p.brakeCurve) * p.brakeMult) / p.massMult;
  // 곡선 때문에 nominalBrakeRatio^curve 가 작아지므로 아래 한계를 둠
  const aSafe = Math.max(a, p.maxBrakeDecel * 0.35 * p.brakeMult / p.massMult);
  return (v0 * v0) / (2 * aSafe) + v0 * leadTime;
}

/** (디버그용) 지금 브레이크량을 그대로 유지하면 어디서 서는지 */
export function predictStopX(s: TrainState, p: TrainParams): number {
  if (s.stopped) return s.x;
  const sim: TrainState = { ...s };
  const holdBrake = sim.brake;
  let guard = 0;
  const dt = 1 / 60;
  while (!sim.stopped && guard++ < 60 * 120) {
    sim.brake = holdBrake;
    const d = decelAt(holdBrake, sim.v, p);
    if (d <= 0) return Infinity;
    const nv = sim.v - d * dt;
    if (nv <= 0) {
      sim.x += (sim.v * sim.v) / (2 * d);
      return sim.x;
    }
    sim.x += ((sim.v + nv) / 2) * dt;
    sim.v = nv;
  }
  return Infinity;
}
