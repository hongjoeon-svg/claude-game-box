// =====================================================================
//  Capacitor(iOS 앱) 안에서 실행 중인지 + 네이티브 기능 연결
//  웹 브라우저에서는 아무것도 하지 않음 → 웹 대체 구현(localStorage, vibrate, Web Share)이 그대로 동작
// =====================================================================
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { setNativeHaptics } from './haptics';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/** 앱 시작 때 한 번 */
export function initNative(): void {
  if (!isNative()) return;
  document.documentElement.classList.add('native');
  // 진동: Capacitor Haptics (아이폰 Taptic Engine)
  setNativeHaptics({
    impact(style) {
      void Haptics.impact({
        style: style === 'light' ? ImpactStyle.Light : style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Heavy,
      });
    },
    notify(type) {
      void Haptics.notification({
        type: type === 'success' ? NotificationType.Success : type === 'warning' ? NotificationType.Warning : NotificationType.Error,
      });
    },
  });
}
