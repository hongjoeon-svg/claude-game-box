// ─────────────────────────────────────────────────────────────
// 채우기 도구용 영역 찾기 (순수 함수)
// 시작점과 색이 비슷하고(tolerance) 서로 이어진 픽셀을 찾음.
// allowed(실루엣) 밖으로는 절대 퍼지지 않음.
// ─────────────────────────────────────────────────────────────

/**
 * @param rgb      픽셀별 [r,g,b] (길이 w*h*3)
 * @param allowed  1=채울 수 있는 픽셀
 * @param tol      허용 색 차이 (RGB 유클리드 거리)
 * @returns        1=채울 픽셀, 그리고 바운딩 박스
 */
export function floodRegion(
  rgb: ArrayLike<number>, allowed: ArrayLike<number>, w: number, h: number,
  sx: number, sy: number, tol: number,
): { mask: Uint8Array; minX: number; minY: number; maxX: number; maxY: number; count: number } {
  const mask = new Uint8Array(w * h);
  const out = { mask, minX: w, minY: h, maxX: -1, maxY: -1, count: 0 };
  sx = Math.floor(sx); sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return out;
  const s = sy * w + sx;
  if (!allowed[s]) return out;
  const r0 = rgb[s * 3], g0 = rgb[s * 3 + 1], b0 = rgb[s * 3 + 2];
  const tol2 = tol * tol;
  const similar = (i: number) => {
    const dr = rgb[i * 3] - r0, dg = rgb[i * 3 + 1] - g0, db = rgb[i * 3 + 2] - b0;
    return dr * dr + dg * dg + db * db <= tol2;
  };
  // 스캔라인 방식: 가로 한 줄씩 채우고 위/아래 줄 후보를 스택에 쌓음
  const stack: number[] = [sx, sy];
  while (stack.length) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    let i = y * w + x;
    if (mask[i] || !allowed[i] || !similar(i)) continue;
    while (x > 0 && !mask[i - 1] && allowed[i - 1] && similar(i - 1)) { x--; i--; }
    let upOpen = false, downOpen = false;
    while (x < w && !mask[i] && allowed[i] && similar(i)) {
      mask[i] = 1;
      out.count++;
      if (x < out.minX) out.minX = x;
      if (x > out.maxX) out.maxX = x;
      if (y < out.minY) out.minY = y;
      if (y > out.maxY) out.maxY = y;
      if (y > 0) {
        const u = i - w;
        const ok = !mask[u] && allowed[u] && similar(u);
        if (ok && !upOpen) { stack.push(x, y - 1); upOpen = true; } else if (!ok) upOpen = false;
      }
      if (y < h - 1) {
        const d = i + w;
        const ok = !mask[d] && allowed[d] && similar(d);
        if (ok && !downOpen) { stack.push(x, y + 1); downOpen = true; } else if (!ok) downOpen = false;
      }
      x++; i++;
    }
  }
  return out;
}

/** 마스크를 1픽셀 넓힘 (allowed 안에서만) — 안티앨리어싱 틈새 메우기 */
export function dilate(mask: Uint8Array, allowed: ArrayLike<number>, w: number, h: number): Uint8Array {
  const out = mask.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (mask[i] || !allowed[i]) continue;
      if ((x > 0 && mask[i - 1]) || (x < w - 1 && mask[i + 1]) || (y > 0 && mask[i - w]) || (y < h - 1 && mask[i + w])) out[i] = 1;
    }
  return out;
}
