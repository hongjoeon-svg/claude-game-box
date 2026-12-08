// 리듬 입력: DOM pointerdown/up을 직접 듣고 event.timeStamp(입력이 실제로 들어온 시각)를 넘긴다.
// Phaser 입력은 프레임 루프에서 처리되므로 판정·녹음에는 쓰지 않는다(버튼 UI에만 사용).

export type TapHandler = (perfMs: number, clientX: number, clientY: number, pointerId: number) => void;
export type ReleaseHandler = (perfMs: number, pointerId: number) => void;

/** event.timeStamp를 performance.now() 기준 ms로. 이상하면 현재 시각 */
export function eventPerfTime(e: Event): number {
  const now = performance.now();
  const ts = e.timeStamp;
  if (ts > 0 && ts <= now + 5 && now - ts < 1000) return ts;
  return now;
}

export class TapInput {
  private handlers = new Set<TapHandler>();
  private releaseHandlers = new Set<ReleaseHandler>();

  constructor(target: HTMLElement) {
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const t = eventPerfTime(e);
      for (const h of [...this.handlers]) h(t, e.clientX, e.clientY, e.pointerId);
    });
    const up = (e: PointerEvent) => {
      const t = eventPerfTime(e);
      for (const h of [...this.releaseHandlers]) h(t, e.pointerId);
    };
    // 손가락이 캔버스 밖으로 나가도 놓는 순간을 받도록 window에서 듣는다
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  on(h: TapHandler): () => void {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }

  onRelease(h: ReleaseHandler): () => void {
    this.releaseHandlers.add(h);
    return () => this.releaseHandlers.delete(h);
  }
}
