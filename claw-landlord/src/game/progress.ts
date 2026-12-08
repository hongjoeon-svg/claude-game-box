// =====================================================================
//  진행도 계산 — 업그레이드 가격/효과, 등급 확률 (순수 함수만)
// =====================================================================
import { CONFIG } from '../config';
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
