// =====================================================================
//  역 하나 정차 플레이 (물리 + 연출 상태). 화면 그리기는 render/
// =====================================================================
import { tuning } from '../config';
import { approachDistance, createTrain, stepTrain, type TrainParams, type TrainState } from '../core/train';
import { ms } from '../config';
import type { Bubble, Person } from '../render/scene';

export interface StationSetup {
  speedKmh: number;
  brakeMult: number;
  massMult: number;
}

export type Phase = 'run' | 'stopped';

export class StationPlay {
  readonly setup: StationSetup;
  readonly params: TrainParams;
  readonly train: TrainState;
  readonly startX: number;
  readonly v0: number;
  phase: Phase = 'run';
  /** 정차 후 경과 시간 */
  stoppedFor = 0;
  time = 0;
  odometer = 0;
  doorOpen = 0;
  people: Person[] = [];
  bubbles: Bubble[] = [];
  private acc = 0;

  constructor(setup: StationSetup) {
    this.setup = setup;
    this.params = {
      maxBrakeDecel: tuning.maxBrakeDecel,
      brakeRampUp: tuning.brakeRampUp,
      brakeRampDown: tuning.brakeRampDown,
      brakeCurve: tuning.brakeCurve,
      coastDecel: tuning.coastDecel,
      lowSpeedDragBelow: tuning.lowSpeedDragBelow,
      lowSpeedDrag: tuning.lowSpeedDrag,
      brakeMult: setup.brakeMult,
      massMult: setup.massMult,
    };
    this.v0 = ms(setup.speedKmh);
    this.startX = -approachDistance(this.v0, this.params, tuning.nominalBrakeRatio, tuning.leadTime);
    this.train = createTrain(this.startX, this.v0);
  }

  /** 정지선까지 남은 거리 (m) */
  get remaining(): number {
    return -this.train.x;
  }

  get progress(): number {
    return 1 - this.remaining / -this.startX;
  }

  /** 정차하는 순간 true 를 돌려줌 */
  update(dt: number, braking: boolean): boolean {
    this.time += dt;
    let justStopped = false;
    if (this.phase === 'run') {
      this.acc += dt;
      const step = tuning.fixedStep;
      while (this.acc >= step) {
        this.acc -= step;
        const x0 = this.train.x;
        if (stepTrain(this.train, braking, this.params, step)) justStopped = true;
        this.odometer += this.train.x - x0;
        if (this.train.stopped) break;
      }
      if (justStopped) {
        this.phase = 'stopped';
        this.stoppedFor = 0;
      }
    } else {
      this.stoppedFor += dt;
      this.train.brake = Math.max(0, this.train.brake - dt * 0.8);
    }
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < b.life);
    return justStopped;
  }
}
