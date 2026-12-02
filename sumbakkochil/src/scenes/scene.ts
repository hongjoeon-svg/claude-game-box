import type { Ctx } from '../render/draw';
import type { Pt } from '../ui/button';

/** 멀티터치 지원: 모든 포인터 이벤트에 손가락 id가 따라옴 */
export interface Scene {
  enter?(): void;
  exit?(): void;
  update(dt: number): void;
  render(ctx: Ctx): void;
  pointerDown?(p: Pt, id: number): void;
  /** pts: 이번 이벤트에 합쳐진(coalesced) 모든 좌표 — 빠른 드래그도 끊기지 않게 */
  pointerMove?(p: Pt, pts: Pt[], id: number): void;
  pointerUp?(p: Pt, id: number): void;
}

export interface SceneHost {
  go(scene: Scene): void;
  /** 논리 1px 당 실제 캔버스 픽셀 수 (선명한 오프스크린 렌더링용) */
  pixelScale(): number;
}
