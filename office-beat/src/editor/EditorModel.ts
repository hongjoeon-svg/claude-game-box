// 채보 편집 로직 (화면과 분리 → 단위 테스트 가능). 노트는 항상 beat 오름차순 유지.

import { DEFAULT_DOUBLE_GAP, MIN_HOLD_LEN, cloneChart, type Chart, type ChartNote } from '../rhythm/chart';

/** 그리드: 한 박을 몇 칸으로 나눌지. 0 = 스냅 안 함 */
export const GRIDS = [4, 3, 2, 1, 0] as const;
export type Grid = (typeof GRIDS)[number];
export const GRID_LABEL: Record<Grid, string> = { 0: '끔', 1: '1박', 2: '1/2', 3: '1/3', 4: '1/4' };

/** 녹음 중 이 박 수 이상 누르고 있으면 hold로 기록 */
export const HOLD_THRESHOLD = 0.75;
const HOLD_LENS = [0.5, 1, 1.5, 2, 3, 4];
const DOUBLE_GAPS = [0.25, 1 / 3, 0.5, 0.75, 1];
const EPS = 1e-3;

export function snapBeat(beat: number, grid: Grid): number {
  if (!grid) return Math.round(beat * 1000) / 1000;
  return Math.round(Math.round(beat * grid) / grid * 10000) / 10000;
}

export function gridStep(grid: Grid): number {
  return grid ? 1 / grid : 0.25;
}

export class EditorModel {
  chart: Chart;
  private undoStack: string[] = [];
  private passStart = 0;
  private recorded = new Set<ChartNote>();
  /** 변경될 때마다 호출 (자동 임시저장용) */
  onChange: (() => void) | null = null;

  constructor(chart: Chart) {
    this.chart = cloneChart(chart);
    this.sort();
  }

  get notes(): ChartNote[] {
    return this.chart.notes;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  /** 변경 직전에 호출 */
  snapshot(): void {
    this.undoStack.push(JSON.stringify(this.chart));
    if (this.undoStack.length > 100) this.undoStack.shift();
  }

  undo(): boolean {
    const s = this.undoStack.pop();
    if (!s) return false;
    this.chart = JSON.parse(s) as Chart;
    this.changed();
    return true;
  }

  replaceChart(c: Chart): void {
    this.snapshot();
    this.chart = cloneChart(c);
    this.sort();
    this.changed();
  }

  setMeta(meta: Partial<Omit<Chart, 'notes'>>): void {
    this.snapshot();
    Object.assign(this.chart, meta);
    // 곡 길이를 줄이면 밖으로 나간 노트는 지운다
    this.chart.notes = this.chart.notes.filter((n) => n.beat < this.chart.lengthBeats);
    this.changed();
  }

  noteAt(beat: number): ChartNote | undefined {
    return this.notes.find((n) => Math.abs(n.beat - beat) < EPS);
  }

  addNote(beat: number, type: ChartNote['type'] = 'tap', withUndo = true): ChartNote | null {
    if (beat < 0 || beat >= this.chart.lengthBeats || this.noteAt(beat)) return null;
    if (withUndo) this.snapshot();
    const n: ChartNote = { beat, type };
    if (type === 'hold') n.len = 1;
    if (type === 'double') n.gap = DEFAULT_DOUBLE_GAP;
    this.notes.push(n);
    this.sort();
    this.changed();
    return n;
  }

  removeNote(n: ChartNote): void {
    const i = this.notes.indexOf(n);
    if (i < 0) return;
    this.snapshot();
    this.notes.splice(i, 1);
    this.changed();
  }

  nudge(n: ChartNote, delta: number): void {
    const beat = Math.round((n.beat + delta) * 10000) / 10000;
    if (beat < 0 || beat >= this.chart.lengthBeats) return;
    const other = this.noteAt(beat);
    if (other && other !== n) return;
    this.snapshot();
    n.beat = beat;
    this.sort();
    this.changed();
  }

  cycleType(n: ChartNote): void {
    this.snapshot();
    if (n.type === 'tap') {
      n.type = 'double';
      n.gap = DEFAULT_DOUBLE_GAP;
    } else if (n.type === 'double') {
      n.type = 'hold';
      delete n.gap;
      n.len = 1;
    } else {
      n.type = 'tap';
      delete n.len;
    }
    this.changed();
  }

  /** hold 길이 / double 간격을 다음 값으로 */
  cycleLength(n: ChartNote): void {
    if (n.type === 'tap') return;
    this.snapshot();
    const next = (list: number[], cur: number) => list[(list.findIndex((v) => Math.abs(v - cur) < EPS) + 1) % list.length];
    if (n.type === 'hold') n.len = next(HOLD_LENS, n.len ?? 1);
    else n.gap = next(DOUBLE_GAPS, n.gap ?? DEFAULT_DOUBLE_GAP);
    this.changed();
  }

  // ───── 녹음 ─────
  beginPass(startBeat: number): void {
    this.snapshot();
    this.passStart = startBeat;
    this.recorded = new Set();
  }

  /** 누른 순간. 같은 칸에 이미 노트가 있으면 그 노트를 돌려준다(덮어쓰기 대상에서 제외) */
  recordDown(beat: number): ChartNote | null {
    if (beat < 0 || beat >= this.chart.lengthBeats) return null;
    const existing = this.noteAt(beat);
    if (existing) {
      this.recorded.add(existing);
      return existing;
    }
    const n = this.addNote(beat, 'tap', false);
    if (n) this.recorded.add(n);
    return n;
  }

  /** 놓은 순간. 오래 눌렀으면 hold로 바꾼다 */
  recordUp(n: ChartNote, heldBeats: number, grid: Grid): void {
    if (heldBeats < HOLD_THRESHOLD || !this.recorded.has(n)) return;
    n.type = 'hold';
    delete n.gap;
    n.len = Math.max(MIN_HOLD_LEN, snapBeat(heldBeats, grid || 4));
    this.changed();
  }

  /** 녹음 구간 끝. overwrite면 [시작, 끝) 구간의 예전 노트를 지운다 */
  endPass(endBeat: number, overwrite: boolean): number {
    let removed = 0;
    if (overwrite) {
      const before = this.notes.length;
      this.chart.notes = this.notes.filter((n) => this.recorded.has(n) || n.beat < this.passStart - EPS || n.beat >= endBeat);
      removed = before - this.notes.length;
    }
    this.recorded = new Set();
    this.changed();
    return removed;
  }

  private sort(): void {
    this.chart.notes.sort((a, b) => a.beat - b.beat);
  }

  private changed(): void {
    this.onChange?.();
  }
}
