// 진동. 지금은 브라우저 vibrate (안드로이드 크롬 등에서만 동작, iOS 사파리는 무시됨).
// iOS 빌드 때 @capacitor/haptics 의 Haptics.impact() 로 이 파일만 바꾸면 됨.
export type HapticStrength = 'light' | 'medium' | 'heavy';

const MS: Record<HapticStrength, number> = { light: 8, medium: 18, heavy: 35 };

export const haptics = {
  enabled: true,
  impact(strength: HapticStrength = 'light') {
    if (!this.enabled) return;
    try {
      navigator.vibrate?.(MS[strength]);
    } catch {
      /* 지원 안 하면 무시 */
    }
  },
};
