// 판정기: Phaser와 무관한 순수 로직. 시간은 전부 곡 시간(초).

/** 부동소수점 오차 흡수 (1.1 - 1.0 = 0.10000000000000009 같은 경우) */
const EPS = 1e-6;

export type Grade = 'perfect' | 'good' | 'miss';

export interface JudgeWindows {
  perfect: number;
  good: number;
}

export type TapResult =
  /** revived: 프레임 루프가 이미 miss로 처리했던 노트를, 늦게 도착한 입력 이벤트(타임스탬프는 정확)가 되살린 경우 */
  | { kind: 'hit'; index: number; grade: 'perfect' | 'good'; delta: number; revived: boolean }
  | { kind: 'empty'; t: number };

export interface NoteResult {
  grade: Grade;
  /** 탭 시각 - 노트 시각 (초). +면 늦게 침. miss는 null */
  delta: number | null;
  /** update()가 자동으로 매긴 miss (입력이 늦게 도착하면 tap()이 되살릴 수 있음) */
  auto?: boolean;
}

export interface JudgeStats {
  total: number;
  perfect: number;
  good: number;
  miss: number;
  empty: number;
  /** 맞힌 노트들의 평균 오차(초) */
  meanDelta: number;
  /** 오차의 표준편차(초) */
  stdDelta: number;
  /** (perfect + good*0.5) / total */
  accuracy: number;
}

export class Judge {
  readonly results: (NoteResult | null)[];
  /** 아직 판정 안 된 가장 앞 노트 */
  private head = 0;
  private emptyTaps = 0;

  constructor(
    readonly times: readonly number[],
    readonly windows: JudgeWindows,
  ) {
    for (let i = 1; i < times.length; i++) {
      if (times[i] < times[i - 1]) throw new Error('노트 시간은 오름차순이어야 합니다');
    }
    this.results = times.map(() => null);
  }

  /**
   * 탭 1회 판정. 윈도우 안에서 아직 판정 안 된 가장 가까운 노트를 잡는다.
   * 입력 이벤트는 프레임이 밀리면 늦게 도착할 수 있으므로, 자동 miss된 노트도 후보에 넣는다.
   */
  tap(t: number): TapResult {
    const { good, perfect } = this.windows;
    let best = -1;
    let bestAbs = Infinity;
    let j0 = this.head;
    while (j0 > 0 && this.times[j0 - 1] >= t - good - EPS) j0--;
    for (let j = j0; j < this.times.length && this.times[j] <= t + good + EPS; j++) {
      const r = this.results[j];
      if (r && !r.auto) continue;
      const abs = Math.abs(t - this.times[j]);
      if (abs <= good + EPS && abs < bestAbs) {
        best = j;
        bestAbs = abs;
      }
    }
    if (best < 0) {
      this.emptyTaps++;
      return { kind: 'empty', t };
    }
    const delta = t - this.times[best];
    const grade = bestAbs <= perfect + EPS ? 'perfect' : 'good';
    const revived = this.results[best] !== null;
    this.results[best] = { grade, delta };
    return { kind: 'hit', index: best, grade, delta, revived };
  }

  /**
   * 시간 t까지 놓친 노트들을 miss 처리하고 그 인덱스를 돌려준다. 매 프레임 호출.
   * 호출하는 쪽은 t에서 입력 지연 여유(grace)를 빼고 넘기는 것을 권장.
   */
  update(t: number): number[] {
    const missed: number[] = [];
    while (this.head < this.times.length) {
      if (this.results[this.head]) {
        this.head++;
        continue;
      }
      if (this.times[this.head] + this.windows.good + EPS < t) {
        this.results[this.head] = { grade: 'miss', delta: null, auto: true };
        missed.push(this.head);
        this.head++;
        continue;
      }
      break;
    }
    return missed;
  }

  get finished(): boolean {
    return this.results.every((r) => r !== null);
  }

  stats(): JudgeStats {
    let perfect = 0;
    let good = 0;
    let miss = 0;
    const deltas: number[] = [];
    for (const r of this.results) {
      if (!r) continue;
      if (r.grade === 'perfect') perfect++;
      else if (r.grade === 'good') good++;
      else miss++;
      if (r.delta !== null) deltas.push(r.delta);
    }
    const mean = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;
    const variance = deltas.length ? deltas.reduce((a, b) => a + (b - mean) ** 2, 0) / deltas.length : 0;
    const total = this.times.length;
    return {
      total,
      perfect,
      good,
      miss,
      empty: this.emptyTaps,
      meanDelta: mean,
      stdDelta: Math.sqrt(variance),
      accuracy: total ? (perfect + good * 0.5) / total : 0,
    };
  }
}
