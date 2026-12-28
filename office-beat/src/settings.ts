// 설정: 난이도 · 음량 · 햅틱. 저장소 래퍼에 JSON 하나로 저장.

import type { JudgeWindows } from './rhythm/Judge';

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

/** 난이도별 판정 폭(초). 보통 = config.ts JUDGE_WINDOWS 와 같다 */
export const DIFFICULTY_WINDOWS: Record<Difficulty, JudgeWindows> = {
  easy: { perfect: 0.07, good: 0.14 },
  normal: { perfect: 0.045, good: 0.1 },
  hard: { perfect: 0.03, good: 0.07 },
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: '여유', normal: '보통', hard: '칼박자' };
export const DIFFICULTY_DESC: Record<Difficulty, string> = {
  easy: '판정이 넉넉해요. 리듬 게임이 처음이라면',
  normal: '기본 판정 (Perfect ±45ms)',
  hard: '진짜 칼박자. Perfect ±30ms',
};

export interface Settings {
  difficulty: Difficulty;
  /** 0~1 */
  music: number;
  sfx: number;
  haptics: boolean;
  /** 스테이지 시작 전 안내 카드 */
  showCard: boolean;
}

export const DEFAULT_SETTINGS: Settings = { difficulty: 'normal', music: 0.9, sfx: 1, haptics: true, showCard: true };

const clamp01 = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d);

export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  return {
    difficulty: DIFFICULTIES.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : DEFAULT_SETTINGS.difficulty,
    music: clamp01(r.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(r.sfx, DEFAULT_SETTINGS.sfx),
    haptics: typeof r.haptics === 'boolean' ? r.haptics : DEFAULT_SETTINGS.haptics,
    showCard: typeof r.showCard === 'boolean' ? r.showCard : DEFAULT_SETTINGS.showCard,
  };
}
