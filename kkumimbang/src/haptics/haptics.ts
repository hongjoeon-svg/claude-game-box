// 진동(햅틱) 모듈.
// 지금은 navigator.vibrate(안드로이드 크롬 등에서만 동작, iOS 사파리는 무시됨)로 구현.
// ▶ Capacitor 전환 시: 아래 backend 만 @capacitor/haptics 로 바꾸면 된다.
//    import { Haptics, ImpactStyle } from '@capacitor/haptics';
//    impact('light') → Haptics.impact({ style: ImpactStyle.Light })
//    success      → Haptics.notification({ type: NotificationType.Success })
//    selection    → Haptics.selectionChanged()

type Impact = 'light' | 'medium' | 'heavy';

interface HapticsBackend {
  impact(style: Impact): void;
  success(): void;
  selection(): void;
}

const vibrateBackend: HapticsBackend = {
  impact(style) {
    const ms = style === 'light' ? 8 : style === 'medium' ? 16 : 28;
    navigator.vibrate?.(ms);
  },
  success() {
    navigator.vibrate?.([14, 50, 24]);
  },
  selection() {
    navigator.vibrate?.(4);
  },
};

let backend: HapticsBackend = vibrateBackend;
let enabled = true;
let lastAt = 0;

/** 너무 촘촘한 진동은 오히려 지저분하므로 최소 간격을 둔다 */
function gate(minGapMs = 25) {
  const now = performance.now();
  if (!enabled || now - lastAt < minGapMs) return false;
  lastAt = now;
  return true;
}

export const haptics = {
  /** 스티커 붙일 때 (톡) */
  light() { if (gate()) backend.impact('light'); },
  /** 압착 (뽁) */
  medium() { if (gate()) backend.impact('medium'); },
  /** 납품/큰 이벤트 */
  heavy() { if (gate()) backend.impact('heavy'); },
  success() { if (gate(0)) backend.success(); },
  /** 버튼·탭 선택 */
  selection() { if (gate(40)) backend.selection(); },
  setEnabled(v: boolean) { enabled = v; },
  get enabled() { return enabled; },
  /** 네이티브 백엔드 주입용 */
  setBackend(b: HapticsBackend) { backend = b; },
};
