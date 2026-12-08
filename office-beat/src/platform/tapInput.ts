// 리듬 입력: DOM pointerdown을 직접 듣고 event.timeStamp(입력이 실제로 들어온 시각)를 넘긴다.
// Phaser 입력은 프레임 루프에서 처리되므로 판정에는 쓰지 않는다(버튼 UI에만 사용).

export type TapHandler = (perfMs: number, clientX: number, clientY: number) => void;

/** event.timeStamp를 performance.now() 기준 ms로. 이상하면 현재 시각 */
export function eventPerfTime(e: Event): number {
  const now = performance.now();
  const ts = e.timeStamp;
  if (ts > 0 && ts <= now + 5 && now - ts < 1000) return ts;
  return now;
}

export class TapInput {
  private handlers = new Set<TapHandler>();

  constructor(target: HTMLElement) {
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const t = eventPerfTime(e);
      for (const h of [...this.handlers]) h(t, e.clientX, e.clientY);
    });
  }

  on(h: TapHandler): () => void {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }
}
