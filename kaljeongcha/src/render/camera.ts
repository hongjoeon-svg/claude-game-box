import { CONFIG } from '../config';
import type { View } from './view';

/** 열차 위치에 맞춰 카메라 배율/위치 갱신 — 정지선에 가까울수록 확대 */
export function updateCamera(v: View, trainX: number, dt: number): void {
  const c = CONFIG.camera;
  const d = Math.max(0, -trainX);
  const t = 1 - Math.min(1, d / c.zoomStartM);
  const e = t * t * (3 - 2 * t);
  const zoom = c.zoomFar + (c.zoomNear - c.zoomFar) * e;
  // 기준 폭: 세로 화면 폭 (가로로 넓은 PC 창에서도 열차가 너무 커지지 않게)
  const basis = Math.min(v.W, v.H * 0.62);
  const target = (basis / c.viewSpanM) * zoom;
  // 부드럽게 (역이 바뀔 때 튀지 않게)
  v.ppm = dt > 0 ? v.ppm + (target - v.ppm) * Math.min(1, dt * 6) : target;
  v.camX = trainX;
  v.anchorX = v.W * c.trainFrontX;
  v.railY = v.H * c.railY;
}
