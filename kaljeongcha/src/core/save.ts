// =====================================================================
//  저장 데이터 모양 + 갱신 규칙 — 순수 로직 (테스트 대상)
//  실제 읽기/쓰기는 game/store.ts → platform/storage.ts
// =====================================================================
import { CONFIG } from '../config';
import { LINES, type LineId } from '../data/lines';
import { SKIN_UNLOCKS } from '../data/shop';
import type { LineSummary } from './run';

export interface LineBest {
  stars: number;
  bestScore: number;
  /** 완주한 판 중 최저 평균 오차 (없으면 null) */
  bestAvgCm: number | null;
  bestKal: number;
  plays: number;
  clears: number;
  /** 최고 기록 판의 역별 등급 줄 (공유 카드용) */
  bestRow: string;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
}

export interface SaveData {
  v: 1;
  lines: Record<LineId, LineBest>;
  totalKal: number;
  totalStops: number;
  bestCombo: number;
  /** 노선 판 수 (완주 + 운행 중지) — 전면 광고 주기 */
  linesPlayed: number;
  lastLine: LineId;
  skin: string;
  /** 결제로 산 스킨 */
  purchased: string[];
  settings: Settings;
}

export function emptyLineBest(): LineBest {
  return { stars: 0, bestScore: 0, bestAvgCm: null, bestKal: 0, plays: 0, clears: 0, bestRow: '' };
}

export function defaultSave(): SaveData {
  return {
    v: 1,
    lines: { loop: emptyLineBest(), river: emptyLineBest(), airport: emptyLineBest() },
    totalKal: 0,
    totalStops: 0,
    bestCombo: 0,
    linesPlayed: 0,
    lastLine: 'loop',
    skin: 'basic',
    purchased: [],
    settings: { sound: true, haptics: true },
  };
}

/** 저장본을 읽을 때: 빠진 칸은 기본값으로 (버전이 바뀌어도 안 깨지게) */
export function normalizeSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SaveData>;
  const lines = { ...d.lines };
  for (const l of LINES) lines[l.id] = { ...emptyLineBest(), ...(r.lines?.[l.id] ?? {}) };
  return {
    ...d,
    ...r,
    v: 1,
    lines,
    settings: { ...d.settings, ...(r.settings ?? {}) },
    purchased: Array.isArray(r.purchased) ? r.purchased : [],
  };
}

export function totalStars(s: SaveData): number {
  return LINES.reduce((a, l) => a + s.lines[l.id].stars, 0);
}

export function isLineUnlocked(s: SaveData, id: LineId): boolean {
  return totalStars(s) >= CONFIG.lines[id].unlockStars;
}

export interface ApplyResult {
  save: SaveData;
  newBestScore: boolean;
  newBestAvg: boolean;
  newStars: boolean;
  /** 이번 판으로 새로 열린 노선 */
  unlockedLines: LineId[];
  /** 이번 판으로 새로 열린 스킨 */
  unlockedSkins: string[];
  /** 이번 판 뒤 전면 광고를 띄울 차례인지 */
  interstitialDue: boolean;
}

/** 노선 한 판 결과 반영 (원본은 바꾸지 않음) */
export function applySummary(prev: SaveData, sum: LineSummary, row: string): ApplyResult {
  const s: SaveData = JSON.parse(JSON.stringify(prev));
  const id = sum.lineId as LineId;
  const lb = s.lines[id];
  const lockedBefore = LINES.filter((l) => !isLineUnlocked(prev, l.id)).map((l) => l.id);
  const skinsBefore = new Set(ownedSkins(prev));

  lb.plays++;
  const newBestScore = sum.score > lb.bestScore;
  if (newBestScore) lb.bestScore = sum.score;
  let newBestAvg = false;
  if (sum.completed) {
    lb.clears++;
    if (lb.bestAvgCm === null || sum.avgCm < lb.bestAvgCm) {
      lb.bestAvgCm = sum.avgCm;
      lb.bestRow = row;
      newBestAvg = true;
    }
  }
  const newStars = sum.stars > lb.stars;
  if (newStars) lb.stars = sum.stars;
  lb.bestKal = Math.max(lb.bestKal, sum.kalCount);
  s.totalKal += sum.kalCount;
  s.totalStops += sum.stations.length;
  s.bestCombo = Math.max(s.bestCombo, sum.bestCombo);
  s.linesPlayed++;
  s.lastLine = id;

  const every = CONFIG.ads.interstitialEveryLines;
  return {
    save: s,
    newBestScore,
    newBestAvg,
    newStars,
    unlockedLines: lockedBefore.filter((l) => isLineUnlocked(s, l)),
    unlockedSkins: ownedSkins(s).filter((k) => !skinsBefore.has(k)),
    interstitialDue: every > 0 && s.linesPlayed % every === 0,
  };
}

export function skinUnlocked(s: SaveData, skinId: string): boolean {
  const u = SKIN_UNLOCKS[skinId];
  if (!u) return false;
  switch (u.type) {
    case 'free':
      return true;
    case 'kal':
      return s.totalKal >= u.n;
    case 'stars':
      return totalStars(s) >= u.n;
    case 'lineStars':
      return s.lines[u.line].stars >= u.n;
    case 'iap':
      return s.purchased.includes(skinId);
  }
}

export function ownedSkins(s: SaveData): string[] {
  return Object.keys(SKIN_UNLOCKS).filter((k) => skinUnlocked(s, k));
}
