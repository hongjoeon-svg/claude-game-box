// =====================================================================
//  역 하나 정차 플레이 (물리 + 판정 + 연출 상태). 화면 그리기는 render/
//  run → (정차) settle → doors(문 열림 + 결과) → hold → done
// =====================================================================
import { CONFIG, ms, tuning } from '../config';
import { judge, scoreStation, type Judgement, type ScoreResult } from '../core/judge';
import { approachDistance, createTrain, stepTrain, type TrainParams, type TrainState } from '../core/train';
import type { Bubble, Person } from '../render/scene';
import { generatePeople, react } from './crowd';

export interface StationSetup {
  speedKmh: number;
  /** 비: 제동력 배수 */
  brakeMult: number;
  /** 만원: 무게 배수 */
  massMult: number;
  /** 짧은 승강장: 허용 오차 배수 */
  tolScale: number;
  rain: boolean;
  crowd: boolean;
  shortPlatform: boolean;
  /** 급정거 승객 이벤트 (정지선까지 남은 거리 m 에서 발생). null = 없음 */
  stumbleAtM: number | null;
  seed: number;
}

export type Phase = 'run' | 'settle' | 'doors' | 'done';
export type StationEvent = 'stopped' | 'result' | 'stumble' | 'emergency' | null;

const TM = CONFIG.timing;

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
  people: Person[];
  bubbles: Bubble[] = [];
  judgement: Judgement | null = null;
  score: ScoreResult | null = null;
  /** 정차 순간 앞으로 쏠리는 반동 (화면 흔들림용, m) */
  jolt = 0;
  /** 급정거 승객 연출 0→1 */
  stumble = 0;
  stumbleFired = false;
  /** ATC 비상제동 작동 */
  emergency = false;
  private acc = 0;
  private prevCombo: number;

  constructor(setup: StationSetup, prevCombo: number) {
    this.setup = setup;
    this.prevCombo = prevCombo;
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
    this.people = generatePeople(setup.seed, setup.crowd);
  }

  /** 정지선까지 남은 거리 (m) */
  get remaining(): number {
    return -this.train.x;
  }

  get progress(): number {
    return Math.max(0, 1 - this.remaining / -this.startX);
  }

  /** 결과 표시 중인지 (정차 직후 ~ done) */
  get showingResult(): boolean {
    return this.phase === 'doors' || this.phase === 'done';
  }

  /** 다음 역으로 넘어가도 되는 시점 */
  get readyToAdvance(): boolean {
    return this.phase === 'done';
  }

  /**
   * @returns 이번 프레임에 생긴 일
   */
  update(dt: number, braking: boolean, viewLeft: number, viewRight: number): StationEvent {
    this.time += dt;
    let event: StationEvent = null;
    if (this.phase === 'run') {
      this.acc += dt;
      const step = tuning.fixedStep;
      while (this.acc >= step) {
        this.acc -= step;
        const x0 = this.train.x;
        if (!this.emergency && this.train.x > CONFIG.judge.overrunEmergencyM) {
          this.emergency = true;
          this.train.brake = 1;
          event = 'emergency';
        }
        const stopped = stepTrain(this.train, braking || this.emergency, this.params, step);
        this.odometer += this.train.x - x0;
        if (stopped) {
          this.phase = 'settle';
          this.stoppedFor = 0;
          this.jolt = 0.12 + this.train.decel * 0.05;
          this.judgement = judge(this.train.x, this.setup.tolScale);
          this.score = scoreStation(this.judgement, this.prevCombo, this.setup.tolScale);
          event = 'stopped';
          break;
        }
      }
      // 급정거 승객 이벤트
      if (this.setup.stumbleAtM !== null && !this.stumbleFired && this.remaining <= this.setup.stumbleAtM) {
        this.stumbleFired = true;
        event = 'stumble';
      }
    } else {
      this.stoppedFor += dt;
      this.train.brake = Math.max(0, this.train.brake - dt * 0.8);
      if (this.phase === 'settle' && this.stoppedFor >= TM.settle) {
        this.phase = 'doors';
        this.bubbles.push(...react(this.people, this.judgement!.grade, this.setup.seed + 7, viewLeft, viewRight));
        event = 'result';
      }
      if (this.phase === 'doors') {
        this.doorOpen = Math.min(1, (this.stoppedFor - TM.settle) / TM.doorOpen);
        if (this.stoppedFor >= TM.settle + TM.doorOpen + TM.resultHold) this.phase = 'done';
      }
    }
    if (this.stumbleFired && this.stumble < 1) this.stumble = Math.min(1, this.stumble + dt / 1.2);
    this.jolt *= Math.pow(0.004, dt);
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < b.life);
    return event;
  }

  /** 결과 화면을 빨리 넘기기 (탭) */
  skip(): void {
    if (this.phase === 'doors' && this.stoppedFor > TM.settle + 0.25) {
      this.phase = 'done';
    }
  }
}
