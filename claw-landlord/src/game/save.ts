// =====================================================================
//  게임 진행 상태 + 저장/불러오기
// =====================================================================
import { CONFIG } from '../config';
import type { Grade } from '../data/dolls';
import { readStore, writeStore, removeStore } from '../platform/storage';
import { UPGRADE_IDS, UpgradeLevels } from './progress';

export interface GameState {
  version: 1;
  coins: number;
  totalEarned: number; // 지금까지 번 코인 합계 (통계/엔딩용)
  caught: number; // 뽑은 인형 수
  upgrades: UpgradeLevels;
  boostUntil: number; // 광고 부스트 끝나는 시각 (Date.now() 기준 ms)
  /** 도감용 기록: "인형id:등급" → 뽑은 횟수 */
  collection: Record<string, number>;
  lastSeen: number; // 마지막 저장 시각 (오프라인 수익 계산용)
  // ---- 3단계: 뽑기방 ----
  machines: number; // 가진 기계 수 (1 = 1호기만)
  alba: number[]; // 기계별 알바 레벨 (alba[k-1] = k호기, 0 = 미고용, 1호기는 항상 0)
  autoEarned: number; // 알바들이 번 코인 합계 (통계용)
}

export function newGame(): GameState {
  return {
    version: 1,
    coins: 0,
    totalEarned: 0,
    caught: 0,
    upgrades: { clawPower: 0, clawSize: 0, dollQuality: 0 },
    boostUntil: 0,
    collection: {},
    lastSeen: Date.now(),
    machines: 1,
    alba: new Array(CONFIG.arcade.maxMachines).fill(0),
    autoEarned: 0,
  };
}

/** 저장된 게임 불러오기 — 깨졌거나 없으면 새 게임 */
export function loadGame(): GameState {
  const raw = readStore(CONFIG.save.key);
  const base = newGame();
  if (!raw) return base;
  try {
    const d = JSON.parse(raw) as Partial<GameState>;
    const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def);
    const upgrades = { ...base.upgrades };
    for (const id of UPGRADE_IDS) {
      upgrades[id] = Math.min(CONFIG.upgrades[id].max, Math.floor(num(d.upgrades?.[id], 0)));
    }
    const A = CONFIG.arcade;
    const machines = Math.max(1, Math.min(A.maxMachines, Math.floor(num(d.machines, 1))));
    const alba = base.alba.map((_, i) => {
      if (i === 0 || i >= machines) return 0; // 1호기 / 아직 없는 기계는 알바 없음
      const v = Array.isArray(d.alba) ? d.alba[i] : 0;
      return Math.min(A.alba.maxLevel, Math.floor(num(v, 0)));
    });
    return {
      version: 1,
      coins: num(d.coins, 0),
      totalEarned: num(d.totalEarned, 0),
      caught: Math.floor(num(d.caught, 0)),
      upgrades,
      boostUntil: num(d.boostUntil, 0),
      collection: d.collection && typeof d.collection === 'object' ? d.collection : {},
      lastSeen: Math.min(num(d.lastSeen, Date.now()), Date.now()),
      // 2단계 저장에는 없던 값 → 기본값으로 채움
      machines,
      alba,
      autoEarned: num(d.autoEarned, 0),
    };
  } catch {
    return base;
  }
}

export function saveGame(g: GameState): boolean {
  g.lastSeen = Date.now();
  return writeStore(CONFIG.save.key, JSON.stringify(g));
}

export function resetGame(): void {
  removeStore(CONFIG.save.key);
}

export function recordCatch(g: GameState, dollId: string, grade: Grade): void {
  const k = `${dollId}:${grade}`;
  g.collection[k] = (g.collection[k] ?? 0) + 1;
}
