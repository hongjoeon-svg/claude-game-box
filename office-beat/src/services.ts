// 씬들이 공유하는 싱글턴: 오디오 엔진, 시계, 입력, 설정.

import { AudioClock } from './audio/AudioClock';
import { AudioEngine } from './audio/AudioEngine';
import { storage } from './platform/storage';
import type { TapInput } from './platform/tapInput';

export interface CalibrationSave {
  offsetMs: number;
  savedAt: number;
}

const CAL_KEY = 'calibration';

export const engine = new AudioEngine();
export const clock = new AudioClock(engine);

let tapInput: TapInput | null = null;
export function setTapInput(t: TapInput): void {
  tapInput = t;
}
export function taps(): TapInput {
  if (!tapInput) throw new Error('TapInput 미초기화');
  return tapInput;
}

export async function loadCalibration(): Promise<CalibrationSave | null> {
  const c = await storage.getJSON<CalibrationSave>(CAL_KEY);
  if (c && Number.isFinite(c.offsetMs)) {
    clock.offsetSec = c.offsetMs / 1000;
    return c;
  }
  return null;
}

export async function saveCalibration(offsetMs: number): Promise<void> {
  clock.offsetSec = offsetMs / 1000;
  await storage.setJSON(CAL_KEY, { offsetMs, savedAt: Date.now() } satisfies CalibrationSave);
}

/** 디버그 오버레이에 보여줄 값 */
export const debugInfo = {
  bpm: 0,
  lastDeltaMs: null as number | null,
  scene: '',
};
