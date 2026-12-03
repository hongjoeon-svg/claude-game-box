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
  lastSeen: number; // 마지막 저장 시각 (3단계 오프라인 수익 계산용)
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
    return {
      version: 1,
      coins: num(d.coins, 0),
      totalEarned: num(d.totalEarned, 0),
      caught: Math.floor(num(d.caught, 0)),
      upgrades,
      boostUntil: num(d.boostUntil, 0),
      collection: d.collection && typeof d.collection === 'object' ? d.collection : {},
      lastSeen: num(d.lastSeen, Date.now()),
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
