// 판정기: Phaser와 무관한 순수 로직. 시간은 전부 곡 시간(초).
// 판정 시점은 "누름"과 "뗌(홀드 끝)" 두 종류. 뗌은 releaseOf[i] = 짝 누름의 인덱스.

/** 부동소수점 오차 흡수 (1.1 - 1.0 = 0.10000000000000009 같은 경우) */
const EPS = 1e-6;

export type Grade = 'perfect' | 'good' | 'miss';

export interface JudgeWindows {
  perfect: number;
  good: number;
}

export type TapResult =
  /**
   * revived: 프레임 루프가 이미 miss로 처리했던 노트를, 늦게 도착한 입력 이벤트(타임스탬프는 정확)가 되살린 경우
   * hold: 홀드의 누름이면 짝인 뗌 시점 인덱스, 아니면 -1
   */
  | { kind: 'hit'; index: number; grade: 'perfect' | 'good'; delta: number; revived: boolean; hold: number }
  | { kind: 'empty'; t: number };

export interface ReleaseResult {
  /** 뗌 시점 인덱스 */
  index: number;
  /** 짝 누름 인덱스 */
  pressIndex: number;
  grade: Grade;
  delta: number | null;
}

export interface UpdateEvent {
  index: number;
  /** miss: 놓친 누름(또는 누름을 놓쳐 함께 실패한 뗌), perfect: 끝까지 누르고 있던 홀드 완료 */
  grade: 'miss' | 'perfect';
  kind: 'press' | 'release';
}

export interface NoteResult {
  grade: Grade;
  /** 탭 시각 - 노트 시각 (초). +면 늦게 침. miss·자동 완료는 null */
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
  /** 맞힌 누름들의 평균 오차(초). 보정값 추천에 쓴다 */
  meanDelta: number;
  /** 오차의 표준편차(초) */
  stdDelta: number;
  /** 누름 판정 개수 (평균 오차 표본 수 상한) */
  presses: number;
  /** (perfect + good*GOOD_WEIGHT) / total */
  accuracy: number;
}

/** Good 하나가 Perfect의 몇 개 몫인지 */
export const GOOD_WEIGHT = 0.7;

export class Judge {
  readonly results: (NoteResult | null)[];
  readonly releaseOf: readonly number[];
  /** 누름 인덱스 → 뗌 인덱스 (-1이면 홀드 아님) */
  private readonly holdOf: number[];
  /** 지금 누르고 있는 홀드들의 뗌 인덱스 */
  private readonly active = new Set<number>();
  /** 아직 판정 안 된 가장 앞 시점 */
  private head = 0;
  private emptyTaps = 0;

  constructor(
    readonly times: readonly number[],
    readonly windows: JudgeWindows,
    releaseOf?: readonly number[],
  ) {
    for (let i = 1; i < times.length; i++) {
      if (times[i] < times[i - 1]) throw new Error('노트 시간은 오름차순이어야 합니다');
    }
    this.releaseOf = releaseOf ?? times.map(() => -1);
    this.holdOf = times.map(() => -1);
    this.releaseOf.forEach((p, r) => {
      if (p >= 0) this.holdOf[p] = r;
    });
    this.results = times.map(() => null);
  }

  isRelease(i: number): boolean {
    return this.releaseOf[i] >= 0;
  }

  /** 지금 누르고 있는(완료 전) 홀드가 있는지 */
  get holding(): boolean {
    return this.active.size > 0;
  }

  /**
   * 누름 1회 판정. 윈도우 안에서 아직 판정 안 된 가장 가까운 누름 시점을 잡는다.
   * 입력 이벤트는 프레임이 밀리면 늦게 도착할 수 있으므로, 자동 miss된 노트도 후보에 넣는다.
   */
  tap(t: number): TapResult {
    const { good, perfect } = this.windows;
    let best = -1;
    let bestAbs = Infinity;
    let j0 = this.head;
    while (j0 > 0 && this.times[j0 - 1] >= t - good - EPS) j0--;
    for (let j = j0; j < this.times.length && this.times[j] <= t + good + EPS; j++) {
      if (this.isRelease(j)) continue;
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
    const hold = this.holdOf[best];
    if (hold >= 0) {
      // 누름을 놓쳤다고 함께 실패 처리했던 뗌도 되살린다
      if (this.results[hold]?.auto) {
        this.results[hold] = null;
        this.head = Math.min(this.head, hold);
      }
      if (!this.results[hold]) this.active.add(hold);
    }
    return { kind: 'hit', index: best, grade, delta, revived, hold };
  }

  /** press = tap (홀드 스테이지에서 읽기 쉽게) */
  press(t: number): TapResult {
    return this.tap(t);
  }

  /**
   * 손을 뗐을 때. 누르고 있던 홀드를 판정한다.
   * 끝나기 전(good 윈도우보다 일찍) 떼면 miss, 윈도우 안이면 오차로 perfect/good.
   * 끝까지 누르고 있으면 update()가 끝 시각에 perfect로 완료하므로 늦게 떼는 건 상관없다.
   */
  release(t: number): ReleaseResult[] {
    const out: ReleaseResult[] = [];
    for (const r of [...this.active]) {
      this.active.delete(r);
      const delta = t - this.times[r];
      const abs = Math.abs(delta);
      let grade: Grade;
      if (delta < -this.windows.good - EPS) grade = 'miss';
      else grade = abs <= this.windows.perfect + EPS || delta > 0 ? 'perfect' : 'good';
      this.results[r] = { grade, delta: grade === 'miss' ? null : delta };
      out.push({ index: r, pressIndex: this.releaseOf[r], grade, delta: grade === 'miss' ? null : delta });
    }
    return out;
  }

  /**
   * 시간 t까지 놓친 누름을 miss 처리하고, 끝까지 누른 홀드를 완료한다. 매 프레임 호출.
   * 호출하는 쪽은 t에서 입력 지연 여유(grace)를 빼고 넘기는 것을 권장.
   */
  update(t: number): UpdateEvent[] {
    const ev: UpdateEvent[] = [];
    for (let j = this.head; j < this.times.length && this.times[j] <= t + EPS; j++) {
      if (this.results[j]) continue;
      if (this.isRelease(j)) {
        if (this.active.has(j)) {
          this.active.delete(j);
          this.results[j] = { grade: 'perfect', delta: null };
          ev.push({ index: j, grade: 'perfect', kind: 'release' });
        }
        continue;
      }
      if (this.times[j] + this.windows.good + EPS < t) {
        this.results[j] = { grade: 'miss', delta: null, auto: true };
        ev.push({ index: j, grade: 'miss', kind: 'press' });
        const hold = this.holdOf[j];
        if (hold >= 0 && !this.results[hold]) {
          this.results[hold] = { grade: 'miss', delta: null, auto: true };
          ev.push({ index: hold, grade: 'miss', kind: 'release' });
        }
      }
    }
    while (this.head < this.times.length && this.results[this.head]) this.head++;
    return ev;
  }

  get finished(): boolean {
    return this.results.every((r) => r !== null);
  }

  stats(): JudgeStats {
    let perfect = 0;
    let good = 0;
    let miss = 0;
    let presses = 0;
    const deltas: number[] = [];
    this.results.forEach((r, i) => {
      if (!r) return;
      if (r.grade === 'perfect') perfect++;
      else if (r.grade === 'good') good++;
      else miss++;
      if (this.isRelease(i)) return;
      presses++;
      if (r.delta !== null) deltas.push(r.delta);
    });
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
      presses,
      accuracy: total ? (perfect + good * GOOD_WEIGHT) / total : 0,
    };
  }
}

export type StageGrade = 'S' | 'A' | 'B' | 'C';

/** 정확도 → 평가. 기준을 바꾸려면 여기만 고치면 된다 */
export const GRADE_CUTS: [StageGrade, number][] = [
  ['S', 0.93],
  ['A', 0.8],
  ['B', 0.6],
];

export function gradeFor(accuracy: number): StageGrade {
  for (const [g, cut] of GRADE_CUTS) if (accuracy >= cut - EPS) return g;
  return 'C';
}
