// =====================================================================
//  원버튼 입력: 화면 아무 데나 누르고 있으면 true
//  - 터치/마우스 (Pointer Events) + PC 키보드 (스페이스 / ↓)
//  - 여러 손가락: 하나라도 누르고 있으면 브레이크
// =====================================================================

export class OneButton {
  private pointers = new Set<number>();
  private keys = new Set<string>();
  /** 이번 프레임에 새로 눌렸는지 (탭 감지용) */
  private pressedEdge = false;
  enabled = true;
  onPress: (() => void) | null = null;

  constructor(target: HTMLElement) {
    target.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        /* 무시 */
      }
      const was = this.down;
      this.pointers.add(e.pointerId);
      if (!was) this.edge();
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
    };
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
    target.addEventListener('lostpointercapture', up);
    // iOS 길게 누르기 메뉴 / 확대 방지
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' && e.code !== 'ArrowDown' && e.code !== 'KeyB') return;
      if ((e.target as HTMLElement)?.closest?.('input, button, select')) return;
      e.preventDefault();
      if (!this.enabled || e.repeat) return;
      const was = this.down;
      this.keys.add(e.code);
      if (!was) this.edge();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    // 앱이 백그라운드로 가면 손 뗀 것으로
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
  }

  private edge(): void {
    this.pressedEdge = true;
    this.onPress?.();
  }

  get down(): boolean {
    return this.enabled && (this.pointers.size > 0 || this.keys.size > 0);
  }

  consumePress(): boolean {
    const p = this.pressedEdge;
    this.pressedEdge = false;
    return p;
  }

  reset(): void {
    this.pointers.clear();
    this.keys.clear();
    this.pressedEdge = false;
  }
}
