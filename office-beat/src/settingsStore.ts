// 설정 불러오기/저장 + 오디오·햅틱에 바로 반영.

import { haptics } from './platform/haptics';
import { storage } from './platform/storage';
import { engine } from './services';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from './settings';

const KEY = 'settings';
let current: Settings = { ...DEFAULT_SETTINGS };

export function settings(): Settings {
  return current;
}

function apply(): void {
  // 음량은 귀에 맞게 제곱 곡선
  engine.music.gain.value = current.music ** 2;
  engine.sfx.gain.value = current.sfx ** 2;
  haptics.setEnabled(current.haptics);
}

export async function loadSettings(): Promise<Settings> {
  current = sanitizeSettings(await storage.getJSON<unknown>(KEY));
  apply();
  return current;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  current = sanitizeSettings({ ...current, ...patch });
  apply();
  void storage.setJSON(KEY, current);
  return current;
}
