import type { Build, GameDef, Grade, SpecKey, Target, Workload } from './types';

export const GRADE_LABEL: Record<Grade, string> = { 0: '실행 불가', 1: '하옵', 2: '중옵', 3: '고옵', 4: '풀옵' };
export const GRADE_FPS: Record<Grade, string> = { 0: '30fps 미만', 1: '60fps', 2: '60fps+', 3: '100fps+', 4: '144fps+' };

export interface PerfReport {
  cpuSingle: number;
  cpuMulti: number;
  gpu: number;
  workloads: Record<Workload, number>;
  games: Record<string, { score: number; grade: Grade }>;
  specs: Record<SpecKey, number>;
}

/** 가중 조화평균 — 약한 쪽이 결과를 끌어내림(병목) */
export function bottleneck(gpuWeight: number, gpu: number, cpu: number): number {
  if (gpu <= 0 || cpu <= 0) return 0;
  return 1 / (gpuWeight / gpu + (1 - gpuWeight) / cpu);
}

export function gpuScore(b: Build): number {
  return b.gpu?.score ?? b.cpu?.igpu ?? 0;
}

/** 게임용 RAM 보정: 16GB 미만이면 끊김 */
function gamingRamFactor(ramGB: number): number {
  if (ramGB >= 16) return 1;
  if (ramGB >= 8) return 0.85;
  return 0.6;
}

export function gameScore(b: Build, game: GameDef): number {
  const s = bottleneck(game.gpuWeight, gpuScore(b), b.cpu?.single ?? 0);
  return s * gamingRamFactor(b.ram?.capacityGB ?? 0);
}

export function gradeFor(score: number, thresholds: GameDef['thresholds']): Grade {
  let g: Grade = 0;
  for (let i = 0; i < 4; i++) if (score >= thresholds[i]) g = (i + 1) as Grade;
  return g;
}

export function computeWorkloads(b: Build): Record<Workload, number> {
  const single = b.cpu?.single ?? 0;
  const multi = b.cpu?.multi ?? 0;
  const g = gpuScore(b);
  const ramGB = b.ram?.capacityGB ?? 0;
  const ssdSpeed = b.ssd?.speed ?? 0;
  const vram = b.gpu?.vramGB ?? 0;

  const gaming = bottleneck(0.65, g, single) * gamingRamFactor(ramGB);

  const ramEdit = Math.min(100, (ramGB / 64) * 100);
  let editing = 0.5 * multi + 0.2 * g + 0.2 * ramEdit + 0.1 * ssdSpeed;
  if (ramGB < 16) editing *= 0.6;
  else if (ramGB < 32) editing *= 0.8;

  const ramOffice = ramGB >= 16 ? 100 : ramGB >= 8 ? 60 : 20;
  const office = 0.6 * single + 0.2 * Math.max(ssdSpeed, b.ssd ? 50 : 0) + 0.2 * ramOffice;

  const ai = (b.gpu ? b.gpu.score : 0) * Math.min(1, vram / 16);

  const streaming = bottleneck(0.55, g, multi) * gamingRamFactor(ramGB);

  return { gaming, editing, office, ai, streaming };
}

export function computeSpecs(b: Build): Record<SpecKey, number> {
  return {
    ramGB: b.ram?.capacityGB ?? 0,
    vramGB: b.gpu?.vramGB ?? 0,
    storageGB: b.ssd?.capacityGB ?? 0,
  };
}

export function computePerf(b: Build, games: readonly GameDef[]): PerfReport {
  const out: PerfReport['games'] = {};
  for (const g of games) {
    const score = gameScore(b, g);
    out[g.id] = { score, grade: gradeFor(score, g.thresholds) };
  }
  return {
    cpuSingle: b.cpu?.single ?? 0,
    cpuMulti: b.cpu?.multi ?? 0,
    gpu: gpuScore(b),
    workloads: computeWorkloads(b),
    games: out,
    specs: computeSpecs(b),
  };
}

/** 목표 대비 달성 비율. 1 이상이면 충족 */
export function targetRatio(t: Target, perf: PerfReport, games: ReadonlyMap<string, GameDef>): number {
  switch (t.kind) {
    case 'game': {
      if (t.minGrade <= 0) return 1;
      const g = games.get(t.gameId);
      if (!g) throw new Error(`게임 없음: ${t.gameId}`);
      const need = g.thresholds[t.minGrade - 1];
      return (perf.games[t.gameId]?.score ?? 0) / need;
    }
    case 'workload':
      return t.min <= 0 ? 1 : perf.workloads[t.workload] / t.min;
    case 'spec':
      return t.min <= 0 ? 1 : perf.specs[t.spec] / t.min;
  }
}
