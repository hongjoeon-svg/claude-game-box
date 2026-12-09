// 스테이지 "화면" 인터페이스.
// 공통 씬(RhythmStageScene)이 시계·판정·입력·일시정지·결과를 맡고,
// 각 스테이지는 이 클래스를 상속해 화면 + 신호음 + 리액션만 만든다.
//
// 시간은 전부 곡 시간(초). 화면 위치는 update(t)에서 t로 다시 계산한다 (dt 누적 금지).

import type Phaser from 'phaser';
import type { ScheduledEvent } from '../audio/Scheduler';
import { DEFAULT_DOUBLE_GAP, beatToSec, type Chart, type ChartNote, type JudgePoint } from '../rhythm/chart';
import type { Grade, StageGrade } from '../rhythm/Judge';

export interface ViewCtx {
  scene: Phaser.Scene;
  chart: Chart;
  /** 판정 시점 전부 (누름 + 홀드 뗌), 시간순 */
  points: JudgePoint[];
  /** points[i]가 뗌이면 짝 누름 인덱스, 아니면 -1 */
  releaseOf: number[];
  /** 초/박 */
  spb: number;
  /** safe area 위/아래 여백 (디자인 px) */
  top: number;
  bottom: number;
  audio: BaseAudioContext;
  /** 효과음 출력 (판정 직후 바로 울리는 소리) */
  sfx: AudioNode;
}

export abstract class StageView {
  /** 화면 아래 안내 문구 */
  abstract readonly hint: string;
  /** Perfect/Good/Miss 글자 위치 */
  popupY = 700;
  protected c!: ViewCtx;

  init(c: ViewCtx): void {
    this.c = c;
    this.build();
  }

  protected get scene(): Phaser.Scene {
    return this.c.scene;
  }

  protected get now(): number {
    return this.c.audio.currentTime;
  }

  /** 박 → 곡 시간 */
  protected sec(beat: number): number {
    return beatToSec(this.c.chart, beat);
  }

  protected note(i: number): ChartNote {
    return this.c.chart.notes[this.c.points[i].noteIndex];
  }

  /** 누름 시점들의 인덱스 */
  protected pressIndices(): number[] {
    return this.c.points.flatMap((p, i) => (p.kind === 'press' ? [i] : []));
  }

  /** 누름 시점 i가 홀드면 뗌 시점 인덱스 */
  protected releaseFor(i: number): number {
    return this.c.releaseOf.indexOf(i);
  }

  /** 각 "노트" 단위(double은 1개로 묶음) 시작 박과 종류 */
  protected notes(): { note: ChartNote; index: number; beat: number }[] {
    return this.c.chart.notes.map((note, index) => ({ note, index, beat: note.beat }));
  }

  protected doubleGap(n: ChartNote): number {
    return n.gap ?? DEFAULT_DOUBLE_GAP;
  }

  protected abstract build(): void;

  /** 음악 위에 얹을 신호음 (박자 맞춰 예약됨) */
  cues(): ScheduledEvent[] {
    return [];
  }

  abstract update(t: number): void;

  /** 누름 판정 성공 */
  abstract onHit(index: number, grade: 'perfect' | 'good', delta: number): void;

  /** 노트 없는 곳을 누름 */
  abstract onEmpty(t: number): void;

  /** 누름을 놓침 */
  abstract onMiss(index: number): void;

  /** 홀드 시작 (onHit 다음에 불림) */
  onHoldStart(_press: number, _release: number): void {}

  /** 홀드 끝: 일찍 뗌(miss), 끝 근처에서 뗌(perfect/good), 끝까지 누름(perfect, auto) */
  onHoldEnd(_release: number, _grade: Grade, _auto: boolean): void {}

  /** 손을 뗌 (홀드와 무관하게 매번) */
  onUp(_t: number): void {}

  /** 곡이 끝나고 결과 화면 직전 */
  onFinish(): void {}
}

/** 스테이지 정보: 화면 클래스 + 결과 화면 문구 */
export interface ViewDef {
  create: () => StageView;
  /** 결과 화면 제목 */
  resultTitle: string;
  /** 평가별 부장님 한마디 (여러 개면 무작위) */
  comments: Record<StageGrade, string[]>;
}

/** 다른 시점들을 offsetBeats만큼 당겨 신호음으로 (따라 하기 스테이지용) */
export function mirrorCues(c: ViewCtx, offsetBeats: number, play: (p: JudgePoint, when: number, out: AudioNode) => void): ScheduledEvent[] {
  const off = offsetBeats * c.spb;
  return c.points.map((p) => ({ t: p.time - off, play: (w, o) => play(p, w, o) }));
}
