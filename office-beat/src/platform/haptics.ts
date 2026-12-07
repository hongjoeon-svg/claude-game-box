// 햅틱 인터페이스. 지금은 웹 구현(navigator.vibrate — iOS 사파리에선 무동작)만 있다.
// 나중에 Capacitor Haptics로 교체:
//   import { Haptics, ImpactStyle } from '@capacitor/haptics';
//   setHaptics({ impact: (k) => Haptics.impact({ style: k === 'heavy' ? ImpactStyle.Heavy : ... }) });

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'error';

export interface HapticsDriver {
  impact(kind: HapticKind): void;
}

const VIBRATE_MS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 15,
  heavy: 25,
  success: [10, 40, 10],
  error: [30, 30, 30],
};

class WebHaptics implements HapticsDriver {
  impact(kind: HapticKind): void {
    try {
      navigator.vibrate?.(VIBRATE_MS[kind]);
    } catch {
      /* 미지원 */
    }
  }
}

let driver: HapticsDriver = new WebHaptics();
let enabled = true;

export const haptics = {
  impact(kind: HapticKind): void {
    if (enabled) driver.impact(kind);
  },
  setDriver(d: HapticsDriver): void {
    driver = d;
  },
  setEnabled(on: boolean): void {
    enabled = on;
  },
};
