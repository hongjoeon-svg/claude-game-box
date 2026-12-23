// iOS(Capacitor) 네이티브 연동. 브라우저에서는 전부 웹 방식으로 동작합니다.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';
import { App } from '@capacitor/app';
import type { KeyValueStore } from '../core';

export const isNative = Capacitor.isNativePlatform();

/** 앱 저장소: iOS에서는 UserDefaults(Preferences) — WebView 저장소와 달리 iOS가 임의로 지우지 않음 */
export const preferencesStore: KeyValueStore = {
  get: async (key) => (await Preferences.get({ key })).value,
  set: (key, value) => Preferences.set({ key, value }),
  remove: (key) => Preferences.remove({ key }),
};

export type HapticKind = 'light' | 'medium' | 'success' | 'error';

/** 아이폰 탭틱 엔진 진동 */
export function nativeHaptic(kind: HapticKind) {
  const p =
    kind === 'light' ? Haptics.impact({ style: ImpactStyle.Light })
    : kind === 'medium' ? Haptics.impact({ style: ImpactStyle.Medium })
    : Haptics.notification({ type: kind === 'success' ? NotificationType.Success : NotificationType.Error });
  p.catch(() => { /* 무시 */ });
}

/** 시작 시 한 번: 상태바 숨김 + 백그라운드 전환 감지 */
export function initNative(onActiveChange: (active: boolean) => void) {
  if (!isNative) return;
  StatusBar.hide().catch(() => { /* 무시 */ });
  void App.addListener('appStateChange', ({ isActive }) => onActiveChange(isActive));
}
