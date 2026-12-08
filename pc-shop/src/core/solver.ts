// 요청을 만족하는 "가장 싼 깔끔한 견적"을 찾는 탐색기.
// - 손님 요청이 항상 풀 수 있는지 보장 (request.ts)
// - 예산 산정의 기준 (최소 견적가 × 여유 배율)
// - 나중에 튜토리얼 힌트 / "모범 답안" 표시에도 사용
//
// 성능은 CPU·GPU·RAM·SSD 로만 결정되므로 이 4개를 전수 탐색하고,
// 나머지(보드·파워·케이스·쿨러)는 조건을 만족하는 가장 싼 것을 고릅니다.

import type { Catalog } from './catalog';
import type { Build, Category, CasePart, CoolerPart, CpuPart, GpuPart, MoboPart, Part, Prefs, PsuPart, RamPart, SsdPart, Target } from './types';
import { AIO_EXHAUST_BONUS, AIRFLOW_W_PER_LEVEL, PSU_SAFE_LOAD, STOCK_COOLER_CAPACITY, checkBuild, powerDraw } from './compat';
import { computePerf, targetRatio } from './perf';

export interface SolveOptions {
  targets: readonly Target[];
  /** small 만 필수 조건으로 취급 (ATX 미지원 케이스). 색상 등은 취향 점수 영역 */
  prefs?: Prefs;
  /** 쓸 수 있는 부품 필터 (평판 해금 등) */
  filter?: (p: Part) => boolean;
  /** 교체 불가 카테고리와 기존 부품 (업그레이드 의뢰) */
  locked?: readonly Category[];
  existing?: Build;
}

export interface SolveResult {
  build: Build;
  /** 새로 넣는 부품의 시장가 합 (조립비 제외) */
  msrp: number;
  /** 새로 넣는 부품의 도매가 합 */
  cost: number;
}

export function solveCheapest(cat: Catalog, opts: SolveOptions): SolveResult | null {
  const filter = opts.filter ?? (() => true);
  const locked = new Set(opts.locked ?? []);
  const existing = opts.existing ?? {};
  const small = !!opts.prefs?.small;

  // 손님이 원래 갖고 있던 부품은 공짜 (업그레이드 의뢰)
  const price = (c: Category, p?: Part) => (!p || existing[c]?.id === p.id ? 0 : p.msrp);
  function options<C extends Category>(c: C): (Build[C] | undefined)[] {
    if (locked.has(c)) return [existing[c]];
    const list = (cat.byCategory[c] as Part[]).filter((p) => filter(p) || existing[c]?.id === p.id);
    return list.sort((a, b) => price(c, a) - price(c, b)) as Build[C][];
  }

  const cpus = options('cpu') as (CpuPart | undefined)[];
  const gpusAll = options('gpu') as (GpuPart | undefined)[];
  const rams = options('ram') as (RamPart | undefined)[];
  const ssds = options('ssd') as (SsdPart | undefined)[];
  const mobos = options('mobo') as (MoboPart | undefined)[];
  const psus = options('psu') as (PsuPart | undefined)[];
  const cases = (options('case') as (CasePart | undefined)[]).filter((c) => !small || !c || isSmallCase(c));
  const coolers = options('cooler') as (CoolerPart | undefined)[];

  let best: SolveResult | null = null;

  for (const cpu of cpus) {
    if (!cpu) continue;
    const gpus: (GpuPart | undefined)[] = locked.has('gpu') ? gpusAll : cpu.igpu > 0 ? [undefined, ...gpusAll] : gpusAll;
    const cpuNeedsCooler = !cpu.stockCooler || cpu.tdp > STOCK_COOLER_CAPACITY;
    for (const gpu of gpus) {
      for (const ram of rams) {
        if (!ram) continue;
        for (const ssd of ssds) {
          if (!ssd) continue;
          const partial = price('cpu', cpu) + price('gpu', gpu) + price('ram', ram) + price('ssd', ssd);
          if (best && partial >= best.msrp) continue;
          const core: Build = { cpu, gpu, ram, ssd };
          const perf = computePerf(core, cat.games);
          if (!opts.targets.every((t) => targetRatio(t, perf, cat.gamesById) >= 1)) continue;

          const draw = powerDraw(core);
          const heat = cpu.tdp + (gpu?.power ?? 0);
          const psu = psus.find((p) => p && draw <= p.wattage * PSU_SAFE_LOAD);
          if (!psu) continue;

          for (const mobo of mobos) {
            if (!mobo || mobo.socket !== cpu.socket || mobo.ramType !== ram.ramType || ram.sticks > mobo.ramSlots) continue;
            if (ssd.iface === 'NVMe' && mobo.m2Slots < 1) continue;
            if (small && mobo.formFactor === 'ATX') continue;
            const base = partial + price('mobo', mobo) + price('psu', psu);
            if (best && base >= best.msrp) continue;

            for (const pcCase of cases) {
              if (!pcCase || !pcCase.forms.includes(mobo.formFactor)) continue;
              if (gpu && gpu.lengthMm > pcCase.maxGpuMm) continue;
              const withCase = base + price('case', pcCase);
              if (best && withCase >= best.msrp) continue;

              const coolerChoices: (CoolerPart | undefined)[] = cpuNeedsCooler || locked.has('cooler') ? coolers : [undefined, ...coolers];
              for (const cooler of coolerChoices) {
                if (cpuNeedsCooler && !cooler) continue;
                if (cooler) {
                  if (!cooler.sockets.includes(cpu.socket) || cooler.capacityW < cpu.tdp) continue;
                  if (cooler.type === 'air' && cooler.heightMm > pcCase.maxCoolerMm) continue;
                  if (cooler.type === 'aio' && cooler.radiatorMm > pcCase.radiatorMm) continue;
                }
                const capacity = pcCase.airflow * AIRFLOW_W_PER_LEVEL + (cooler?.type === 'aio' ? AIO_EXHAUST_BONUS : 0);
                if (heat > capacity) continue;
                const total = withCase + price('cooler', cooler);
                if (best && total >= best.msrp) continue;

                const build: Build = { cpu, mobo, ram, gpu, ssd, psu, case: pcCase, cooler };
                const check = checkBuild(build);
                if (!check.ok || check.issues.length > 0) continue;
                best = { build, msrp: total, cost: newPartsCost(build, existing) };
                break; // 쿨러는 가격순이므로 첫 성공이 최저가
              }
            }
          }
        }
      }
    }
  }
  return best;
}

function newPartsCost(b: Build, existing: Build): number {
  let sum = 0;
  for (const [c, p] of Object.entries(b) as [Category, Part | undefined][]) if (p && existing[c]?.id !== p.id) sum += p.cost;
  return sum;
}

/** '작은 PC' 취급: ATX 보드가 안 들어가는 케이스 (미니타워·ITX) */
export function isSmallCase(c: CasePart): boolean {
  return !c.forms.includes('ATX');
}
