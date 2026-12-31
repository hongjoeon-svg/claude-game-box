// =====================================================================
//  노선 한 판 진행 상태 — 순수 로직 (테스트 대상)
// =====================================================================
import { CONFIG } from '../config';
import { hashStr, mulberry32 } from './rng';
import type { Grade, Judgement, ScoreResult } from './judge';
import { stationSpeed, type LineDef, type Mod } from '../data/lines';
import type { StationSetup } from '../game/stationPlay';

export interface StationRecord {
  name: string;
  mods: Mod[];
  grade: Grade;
  absCm: number;
  errorCm: number;
  points: number;
  combo: number;
}

export interface LineSummary {
  lineId: string;
  completed: boolean;
  stations: StationRecord[];
  score: number;
  avgCm: number;
  kalCount: number;
  bestCombo: number;
  fails: number;
  stars: number;
}

/** 평균 오차 (실패 역은 failCountsAsCm 로 계산) */
export function averageCm(records: StationRecord[]): number {
  if (!records.length) return 0;
  const cap = CONFIG.judge.failCountsAsCm;
  const sum = records.reduce((a, r) => a + (r.grade === 'fail' ? cap : r.absCm), 0);
  return Math.round(sum / records.length);
}

export function computeStars(completed: boolean, avgCm: number): number {
  if (!completed) return 0;
  const r = CONFIG.run;
  if (avgCm <= r.threeStarAvgCm) return 3;
  if (avgCm <= r.twoStarAvgCm) return 2;
  return 1;
}

export class LineRun {
  readonly line: LineDef;
  index = 0;
  score = 0;
  combo = 0;
  bestCombo = 0;
  fails = 0;
  records: StationRecord[] = [];
  /** 판마다 다른 승객 배치/이벤트 위치 */
  readonly runSeed: number;
  /** 광고 보고 다시 하기 사용 횟수 */
  retries = 0;

  constructor(line: LineDef, runSeed = Date.now()) {
    this.line = line;
    this.runSeed = runSeed >>> 0;
  }

  get stationCount(): number {
    return this.line.stations.length;
  }

  get station() {
    return this.line.stations[this.index];
  }

  get nextStationName(): string {
    const s = this.line.stations[this.index + 1];
    return s ? s.name : '종착';
  }

  get aborted(): boolean {
    return this.fails >= CONFIG.run.maxFails;
  }

  get finished(): boolean {
    return this.aborted || this.index >= this.stationCount;
  }

  setupFor(i = this.index): StationSetup {
    const def = this.line.stations[i];
    const m = CONFIG.modifiers;
    const has = (x: Mod) => def.mods.includes(x);
    const r = mulberry32(this.runSeed ^ hashStr(this.line.id + i + this.retries));
    return {
      speedKmh: stationSpeed(this.line, i),
      brakeMult: has('rain') ? m.rainBrakeMult : 1,
      massMult: has('crowd') ? m.crowdMassMult : 1,
      tolScale: has('short') ? m.shortTolScale : 1,
      rain: has('rain'),
      crowd: has('crowd'),
      shortPlatform: has('short'),
      stumbleAtM: has('stumble') ? m.stumbleMinM + r() * (m.stumbleMaxM - m.stumbleMinM) : null,
      seed: Math.floor(r() * 1e9),
    };
  }

  /** 정차 결과 기록. 다음 역으로 넘어가는 건 advance() */
  record(j: Judgement, s: ScoreResult): StationRecord {
    const def = this.station;
    const rec: StationRecord = {
      name: def.name,
      mods: [...def.mods],
      grade: j.grade,
      absCm: j.absCm,
      errorCm: j.errorCm,
      points: s.points,
      combo: s.combo,
    };
    this.records.push(rec);
    this.score += s.points;
    this.combo = s.combo;
    this.bestCombo = Math.max(this.bestCombo, s.combo);
    if (j.grade === 'fail') this.fails++;
    return rec;
  }

  /** 마지막 기록이 실패일 때: 광고 보고 이 역 다시 하기 → 기록 취소 */
  undoLastFail(comboBefore: number): void {
    const last = this.records[this.records.length - 1];
    if (!last || last.grade !== 'fail') return;
    this.records.pop();
    this.fails--;
    this.combo = comboBefore;
    this.retries++;
  }

  advance(): void {
    this.index++;
  }

  summary(): LineSummary {
    const completed = !this.aborted && this.records.length >= this.stationCount;
    const avgCm = averageCm(this.records);
    return {
      lineId: this.line.id,
      completed,
      stations: this.records,
      score: this.score,
      avgCm,
      kalCount: this.records.filter((r) => r.grade === 'kal').length,
      bestCombo: this.bestCombo,
      fails: this.fails,
      stars: computeStars(completed, avgCm),
    };
  }
}
