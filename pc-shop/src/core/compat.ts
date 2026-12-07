import type { Build, Category, CompatIssue, BootFail } from './types';
import { CATEGORY_LABEL } from './types';
import { josa } from './text';

/** 기본 쿨러가 감당하는 발열(W) */
export const STOCK_COOLER_CAPACITY = 75;
/** 메인보드·RAM·SSD·팬 등 기본 소비 전력(W) */
export const BASE_POWER = 60;
/** 이 부하율을 넘으면 '파워 빠듯함' 경고 */
export const PSU_SAFE_LOAD = 0.8;
/** 케이스 통풍 1등급당 배출 가능한 발열(W) */
export const AIRFLOW_W_PER_LEVEL = 130;
/** 수랭은 라디에이터로 케이스 밖에 직접 배출 → 여유 증가 */
export const AIO_EXHAUST_BONUS = 60;

export const REQUIRED: readonly Category[] = ['cpu', 'mobo', 'ram', 'ssd', 'psu', 'case'];

export interface CompatResult {
  /** 치명적 문제 없음 = 부팅 성공 */
  ok: boolean;
  issues: CompatIssue[];
  /** 첫 번째 치명 문제의 부팅 실패 연출 종류 */
  bootFail?: BootFail;
  powerDraw: number;
  psuLoad: number;
  heat: number;
  heatCapacity: number;
  /** 소음 1~6 (조용함 ← → 시끄러움) */
  noise: number;
}

export function powerDraw(b: Build): number {
  return (b.cpu?.tdp ?? 0) + (b.gpu?.power ?? 0) + BASE_POWER;
}

export function needsDedicatedGpu(b: Build): boolean {
  return !!b.cpu && b.cpu.igpu <= 0;
}

/** 별도 쿨러가 반드시 필요한지 (기본 쿨러 없음 또는 TDP 초과) */
export function needsCooler(b: Build): boolean {
  if (!b.cpu) return false;
  return !b.cpu.stockCooler || b.cpu.tdp > STOCK_COOLER_CAPACITY;
}

export function checkBuild(b: Build): CompatResult {
  const issues: CompatIssue[] = [];
  const fatal = (code: CompatIssue['code'], categories: Category[], message: string, bootFail: BootFail) =>
    issues.push({ code, severity: 'fatal', categories, message, bootFail });
  const warn = (code: CompatIssue['code'], categories: Category[], message: string) =>
    issues.push({ code, severity: 'warning', categories, message });

  // ── 1. 필수 부품 ──
  for (const c of REQUIRED) {
    if (!b[c]) {
      if (c === 'ssd') fatal('NO_BOOT_DEVICE', ['ssd'], '저장장치가 없어 운영체제를 찾을 수 없어요', 'no_boot_device');
      else fatal('MISSING_PART', [c], `${josa(CATEGORY_LABEL[c], '이', '가')} 빠졌어요`, c === 'psu' ? 'no_power' : 'no_post');
    }
  }
  if (needsDedicatedGpu(b) && !b.gpu)
    fatal('MISSING_PART', ['gpu', 'cpu'], '내장그래픽이 없는 CPU라 그래픽카드가 필요해요', 'no_post');
  if (needsCooler(b) && !b.cooler)
    fatal('THERMAL', ['cooler', 'cpu'], '기본 쿨러가 없는 CPU예요. 쿨러를 달아주세요', 'thermal_shutdown');

  const { cpu, mobo, ram, gpu, ssd, psu, case: pcCase, cooler } = b;

  // ── 2. 소켓·규격 ──
  if (cpu && mobo && cpu.socket !== mobo.socket)
    fatal('SOCKET_MISMATCH', ['cpu', 'mobo'], `CPU 소켓(${cpu.socket})과 메인보드 소켓(${mobo.socket})이 달라요`, 'wont_fit');
  if (cooler && cpu && !cooler.sockets.includes(cpu.socket))
    fatal('COOLER_SOCKET', ['cooler', 'cpu'], `쿨러가 ${cpu.socket} 소켓을 지원하지 않아요`, 'wont_fit');
  if (ram && mobo && ram.ramType !== mobo.ramType)
    fatal('RAM_TYPE', ['ram', 'mobo'], `메인보드는 ${mobo.ramType}인데 RAM은 ${ram.ramType}이에요`, 'no_post');
  if (ram && mobo && ram.sticks > mobo.ramSlots)
    fatal('RAM_SLOTS', ['ram', 'mobo'], `RAM ${ram.sticks}개인데 슬롯은 ${mobo.ramSlots}개뿐이에요`, 'no_post');
  if (ssd && mobo && ssd.iface === 'NVMe' && mobo.m2Slots < 1)
    fatal('NO_BOOT_DEVICE', ['ssd', 'mobo'], 'M.2 슬롯이 없어 NVMe SSD를 꽂을 수 없어요', 'no_boot_device');

  // ── 3. 케이스 크기 ──
  if (pcCase && mobo && !pcCase.forms.includes(mobo.formFactor))
    fatal('FORM_FACTOR', ['case', 'mobo'], `${mobo.formFactor} 보드는 이 케이스에 안 들어가요`, 'wont_fit');
  if (pcCase && gpu && gpu.lengthMm > pcCase.maxGpuMm)
    fatal('GPU_TOO_LONG', ['gpu', 'case'], `그래픽카드(${gpu.lengthMm}mm)가 케이스(최대 ${pcCase.maxGpuMm}mm)보다 길어요`, 'wont_fit');
  if (pcCase && cooler) {
    if (cooler.type === 'air' && cooler.heightMm > pcCase.maxCoolerMm)
      fatal('COOLER_TOO_TALL', ['cooler', 'case'], `쿨러 높이(${cooler.heightMm}mm)가 케이스 한계(${pcCase.maxCoolerMm}mm)를 넘어요`, 'wont_fit');
    if (cooler.type === 'aio' && cooler.radiatorMm > pcCase.radiatorMm)
      fatal('RADIATOR', ['cooler', 'case'], pcCase.radiatorMm === 0
        ? '이 케이스엔 수랭 라디에이터를 달 수 없어요'
        : `${cooler.radiatorMm}mm 라디에이터는 이 케이스(최대 ${pcCase.radiatorMm}mm)에 안 맞아요`, 'wont_fit');
  }

  // ── 4. 전력 ──
  const draw = powerDraw(b);
  const psuLoad = psu ? draw / psu.wattage : Infinity;
  if (psu) {
    if (draw > psu.wattage)
      fatal('PSU_INSUFFICIENT', ['psu'], `소비 전력 ${draw}W가 파워 용량 ${psu.wattage}W를 넘어요`, 'no_power');
    else if (psuLoad > PSU_SAFE_LOAD)
      warn('PSU_TIGHT', ['psu'], `파워 부하율 ${Math.round(psuLoad * 100)}% — 빠듯해요`);
  }

  // ── 5. 발열 ──
  if (cpu && cooler && cooler.capacityW < cpu.tdp)
    fatal('THERMAL', ['cooler', 'cpu'], `쿨러(${cooler.capacityW}W)가 CPU 발열(${cpu.tdp}W)을 못 버텨요`, 'thermal_shutdown');
  const heat = (cpu?.tdp ?? 0) + (gpu?.power ?? 0);
  const heatCapacity = pcCase ? pcCase.airflow * AIRFLOW_W_PER_LEVEL + (cooler?.type === 'aio' ? AIO_EXHAUST_BONUS : 0) : 0;
  if (pcCase && heat > heatCapacity)
    warn('THERMAL_CASE', ['case'], `케이스 통풍이 부족해요 (발열 ${heat}W / 배출 ${heatCapacity}W)`);

  // ── 소음 ──
  let noise = cooler ? cooler.noise : 4;
  if (pcCase && heat > heatCapacity * 0.85) noise += 1;
  if (gpu && gpu.power > 300) noise += 1;

  const firstFatal = issues.find((i) => i.severity === 'fatal');
  return {
    ok: !firstFatal,
    issues,
    bootFail: firstFatal?.bootFail,
    powerDraw: draw,
    psuLoad,
    heat,
    heatCapacity,
    noise,
  };
}

