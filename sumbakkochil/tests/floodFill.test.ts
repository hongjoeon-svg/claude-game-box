import { describe, expect, it } from 'vitest';
import { dilate, floodRegion } from '../src/game/floodFill';

// 10x10: 왼쪽 절반 빨강, 오른쪽 절반 파랑
const W = 10, H = 10;
function img(fn: (x: number, y: number) => [number, number, number]) {
  const a = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a.set(fn(x, y), (y * W + x) * 3);
  return a;
}
const halves = img((x) => (x < 5 ? [255, 0, 0] : [0, 0, 255]));
const all = new Uint8Array(W * H).fill(1);

describe('floodRegion', () => {
  it('이어진 같은 색 영역만 채운다', () => {
    const r = floodRegion(halves, all, W, H, 1, 1, 30);
    expect(r.count).toBe(50);
    expect(r.mask[0]).toBe(1);
    expect(r.mask[9]).toBe(0);
    expect(r.maxX).toBe(4);
  });
  it('허용 영역(실루엣) 밖으로 새지 않는다', () => {
    const allowed = new Uint8Array(W * H);
    for (let y = 2; y < 8; y++) for (let x = 2; x < 8; x++) allowed[y * W + x] = 1;
    const r = floodRegion(halves, allowed, W, H, 3, 3, 30);
    expect(r.count).toBe(18); // x 2~4, y 2~7
    expect(r.mask[0]).toBe(0);
  });
  it('허용 밖에서 시작하면 아무것도 안 채운다', () => {
    const r = floodRegion(halves, new Uint8Array(W * H), W, H, 3, 3, 30);
    expect(r.count).toBe(0);
  });
  it('허용 오차 안의 비슷한 색은 함께 채운다', () => {
    const grad = img((x) => [200 + x * 2, 100, 100]);
    expect(floodRegion(grad, all, W, H, 0, 0, 30).count).toBe(100);
    expect(floodRegion(grad, all, W, H, 0, 0, 5).count).toBeLessThan(100);
  });
  it('dilate는 1픽셀 넓힌다', () => {
    const m = new Uint8Array(W * H);
    m[55] = 1;
    expect(dilate(m, all, W, H).reduce((a, b) => a + b, 0)).toBe(5);
  });
});
