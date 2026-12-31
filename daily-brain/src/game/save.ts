// 저장 데이터 모델. 하나의 JSON 덩어리로 KeyValueStore 에 저장한다.

import type { KeyValueStore } from '../platform/storage';
import type { AnswerRecord, DayResult } from '../core/types';

export type ThemeSetting = 'system' | 'light' | 'dark';

export interface Settings {
  notify: boolean;
  notifyTime: string; // 'HH:MM'
  sound: boolean;
  haptics: boolean;
  theme: ThemeSetting;
}

export const DEFAULT_SETTINGS: Settings = {
  notify: false,
  notifyTime: '08:30',
  sound: true,
  haptics: true,
  theme: 'system',
};

export type PlayMode = 'daily' | 'archive';

/** 풀던 중 앱을 닫아도 이어서 (타이머는 실제 시각 기준이라 닫아도 흘러감 → 재시작 꼼수 방지) */
export interface InProgress {
  date: string;
  mode: PlayMode;
  answers: AnswerRecord[];
  /** 현재 문제 시작 시각 (epoch ms). null 이면 아직 문제를 안 띄움 */
  qStartedAt: number | null;
  /** 광고 시청 등으로 멈춘 시간 (현재 문제) */
  pausedMs: number;
  /** 오늘 힌트를 이미 썼는지 (하루 1회) */
  hintUsed: boolean;
  /** 현재 문제에서 힌트를 썼는지 */
  hintOnCurrent: boolean;
}

export interface SaveData {
  v: 1;
  /** 오늘의 문제 기록 — 날짜당 1회만 (스트릭·통계 대상) */
  daily: Record<string, DayResult>;
  /** 지난 문제 다시 풀기 기록 (스트릭·통계 제외) */
  archive: Record<string, DayResult>;
  progress: InProgress | null;
  settings: Settings;
  /** 구독 상태 캐시 (실제 확인은 purchases.ts) */
  subscribed: boolean;
  /** 광고 시청으로 하나씩 해금한 지난 날짜 */
  unlocked: string[];
}

export function emptySave(): SaveData {
  return { v: 1, daily: {}, archive: {}, progress: null, settings: { ...DEFAULT_SETTINGS }, subscribed: false, unlocked: [] };
}

/** 저장된 값이 깨졌거나 예전 버전이어도 최대한 살려서 읽는다 */
export function parseSave(raw: string | null): SaveData {
  const base = emptySave();
  if (!raw) return base;
  try {
    const o = JSON.parse(raw) as Partial<SaveData>;
    if (!o || typeof o !== 'object') return base;
    return {
      v: 1,
      daily: o.daily && typeof o.daily === 'object' ? o.daily : {},
      archive: o.archive && typeof o.archive === 'object' ? o.archive : {},
      progress: o.progress ?? null,
      settings: { ...DEFAULT_SETTINGS, ...(o.settings ?? {}) },
      subscribed: !!o.subscribed,
      unlocked: Array.isArray(o.unlocked) ? o.unlocked.filter((d): d is string => typeof d === 'string') : [],
    };
  } catch {
    return base;
  }
}

export class SaveManager {
  data: SaveData = emptySave();
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private store: KeyValueStore,
    private key: string,
  ) {}

  async load(): Promise<SaveData> {
    this.data = parseSave(await this.store.get(this.key));
    return this.data;
  }

  /** 순서 보장 저장 (마지막 상태가 항상 남도록 직렬화) */
  save(): Promise<void> {
    const snapshot = JSON.stringify(this.data);
    this.writing = this.writing.then(() => this.store.set(this.key, snapshot)).catch(() => {});
    return this.writing;
  }

  async reset(): Promise<void> {
    const keepSettings = this.data.settings;
    this.data = emptySave();
    this.data.settings = keepSettings;
    await this.store.remove(this.key);
    await this.save();
  }
}
