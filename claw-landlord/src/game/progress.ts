// =====================================================================
//  진행도 계산 — 업그레이드 가격/효과, 등급 확률 (순수 함수만)
// =====================================================================
import { CONFIG } from '../config';
import { DOLLS } from '../data/dolls';
import type { Grade } from '../data/dolls';

export type UpgradeId = keyof typeof CONFIG.upgrades;
export const UPGRADE_IDS: UpgradeId[] = ['clawPower', 'clawSize', 'dollQuality'];

export type UpgradeLevels = Record<UpgradeId, number>;

/** 기계에 넘겨주는 집게 능력치 */
export interface ClawStats {
  strength: number; // 집게 힘 (0~1)
  scale: number; // 집게 크기 배율
  maxGrab: number; // 한 번에 잡을 수 있는 인형 수
  rareChance: number;
  legendChance: number;
}

/** 다음 레벨 가격 (최대 레벨이면 null) */
export function upgradeCost(id: UpgradeId, level: number): number | null {
  const u = CONFIG.upgrades[id];
  if (level >= u.max) return null;
  return Math.round(u.baseCost * Math.pow(u.growth, level));
}

export function gradeOdds(qualityLevel: number): { rare: number; legend: number } {
  const q = CONFIG.upgrades.dollQuality;
  return {
    rare: q.rareBase + q.rarePerLevel * qualityLevel,
    legend: q.legendBase + q.legendPerLevel * qualityLevel,
  };
}

export function clawStatsFor(lv: UpgradeLevels): ClawStats {
  const U = CONFIG.upgrades;
  const odds = gradeOdds(lv.dollQuality);
  return {
    strength: CONFIG.grip.strength + U.clawPower.perLevel * lv.clawPower,
    scale: 1 + U.clawSize.perLevel * lv.clawSize,
    maxGrab: lv.clawSize >= U.clawSize.doubleGrabLevel ? 2 : 1,
    rareChance: odds.rare,
    legendChance: odds.legend,
  };
}

/** 등급 뽑기 */
export function rollGrade(stats: Pick<ClawStats, 'rareChance' | 'legendChance'>, rand = Math.random): Grade {
  const r = rand();
  if (r < stats.legendChance) return 'legend';
  if (r < stats.legendChance + stats.rareChance) return 'rare';
  return 'common';
}

/** 업그레이드 효과 설명 (현재 → 다음) */
export function upgradeEffectText(id: UpgradeId, level: number): { now: string; next: string | null; note?: string } {
  const U = CONFIG.upgrades;
  const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
  const maxed = level >= U[id].max;
  switch (id) {
    case 'clawPower': {
      const s = (l: number) => CONFIG.grip.strength + U.clawPower.perLevel * l;
      return { now: `힘 ${pct(s(level))}`, next: maxed ? null : `힘 ${pct(s(level + 1))}`, note: '덜 놓쳐요' };
    }
    case 'clawSize': {
      const s = (l: number) => 1 + U.clawSize.perLevel * l;
      const dl = U.clawSize.doubleGrabLevel;
      const note = level < dl ? `Lv.${dl}부터 2개 동시 잡기!` : '2개 동시 잡기 가능';
      return { now: `크기 ${pct(s(level))}`, next: maxed ? null : `크기 ${pct(s(level + 1))}`, note };
    }
    case 'dollQuality': {
      // 두 줄이 되지 않게 "희귀 8.5→11.0%" 꼴로 압축
      const o = gradeOdds(level);
      const n = gradeOdds(level + 1);
      const p1 = (v: number) => (v * 100).toFixed(1);
      if (maxed) return { now: `희귀 ${p1(o.rare)}% · 전설 ${p1(o.legend)}%`, next: null, note: '비싼 인형이 더 자주' };
      return {
        now: `희귀 ${p1(o.rare)}→<b>${p1(n.rare)}%</b> · 전설 ${p1(o.legend)}→<b>${p1(n.legend)}%</b>`,
        next: null,
        note: '비싼 인형이 더 자주',
      };
    }
  }
}

// =====================================================================
//  3단계: 뽑기방 (기계 추가 · 자동 뽑기 알바 · 오프라인 수익)
// =====================================================================
/** k호기(2~maxMachines) 구매 가격. 범위 밖이면 null */
export function machineCost(k: number): number | null {
  const A = CONFIG.arcade;
  if (k < 2 || k > A.maxMachines) return null;
  return Math.round(A.machineBaseCost * Math.pow(A.machineGrowth, k - 2));
}

/** k호기 알바를 level → level+1 로 올리는 가격 (level 0 = 고용). 최대면 null */
export function albaCost(k: number, level: number): number | null {
  const al = CONFIG.arcade.alba;
  const mc = machineCost(k);
  if (mc === null || level >= al.maxLevel) return null;
  const hire = mc * al.hireCostRatio;
  return Math.round(hire * Math.pow(al.growth, level));
}

/** 인형 한 개 평균 기본 가치 (등장 가중치 반영) */
const AVG_DOLL_VALUE = (() => {
  const total = DOLLS.reduce((s, d) => s + d.weight, 0);
  return DOLLS.reduce((s, d) => s + d.value * d.weight, 0) / total;
})();

/** 인형 품질 레벨에 따른 평균 등급 배수 */
export function avgGradeMul(qualityLevel: number): number {
  const o = gradeOdds(qualityLevel);
  const G = CONFIG.grades;
  return (1 - o.rare - o.legend) * G.common.valueMul + o.rare * G.rare.valueMul + o.legend * G.legend.valueMul;
}

/** k호기 인형 가치 배수 */
export function tierMul(k: number): number {
  return Math.pow(CONFIG.arcade.tierValueGrowth, Math.max(0, k - 2));
}

export interface AutoStats {
  interval: number; // 한 판 걸리는 시간 (초)
  success: number; // 성공 확률
  perSec: number; // 기대 수익 (초당 코인)
}

/** k호기에 Lv.level 알바가 있을 때의 성능 (level 0 이면 수익 0) */
export function autoStats(k: number, level: number, qualityLevel: number): AutoStats {
  const al = CONFIG.arcade.alba;
  if (level <= 0) return { interval: 0, success: 0, perSec: 0 };
  const interval = al.baseInterval / (1 + al.speedPerLevel * (level - 1));
  const success = Math.min(0.95, al.baseSuccess + al.successPerLevel * (level - 1));
  const perSec = (success * AVG_DOLL_VALUE * avgGradeMul(qualityLevel) * tierMul(k)) / interval;
  return { interval, success, perSec };
}

/** 뽑기방 전체 초당 수익 (부스트 제외) */
export function totalPerSec(machines: number, alba: number[], qualityLevel: number): number {
  let s = 0;
  for (let k = 2; k <= machines; k++) s += autoStats(k, alba[k - 1] ?? 0, qualityLevel).perSec;
  return s;
}

/** 오프라인 수익 계산 — 비운 시간(초)은 최대 maxHours 까지만 인정 */
export function offlineEarnings(awaySec: number, perSec: number): { seconds: number; coins: number } {
  const O = CONFIG.offline;
  const seconds = Math.max(0, Math.min(awaySec, O.maxHours * 3600));
  return { seconds, coins: Math.floor(seconds * perSec * O.efficiency) };
}
