// 캔버스 그리기 헬퍼
import { FONT, OUTLINE, OUTLINE_W, SHADE, SHINE } from './theme';

export type Ctx = CanvasRenderingContext2D;

export function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 외곽선 있는 둥근 사각형 (셰이딩 없음) */
export function box(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number,
  fill: string, stroke: string | null = OUTLINE, lw = OUTLINE_W,
) {
  rrPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/**
 * 셀 셰이딩 물체: 바탕색 + 오른쪽 그림자 띠 + 왼쪽 세로 하이라이트 + 외곽선.
 * 맵의 거의 모든 물건이 이걸로 그려져서 그림체가 통일됨.
 */
export function cel(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string,
  o: { lw?: number; shade?: number; shine?: boolean; stroke?: string | null } = {},
) {
  ctx.save();
  rrPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = SHADE;
  const sw = w * (o.shade ?? 0.26);
  ctx.fillRect(x + w - sw, y, sw, h);
  if (o.shine !== false && w > 18 && h > 24) {
    ctx.fillStyle = SHINE;
    rrPath(ctx, x + w * 0.14, y + Math.min(10, h * 0.12), Math.max(4, w * 0.09), h * 0.55, 6);
    ctx.fill();
  }
  ctx.restore();
  if (o.stroke !== null) {
    rrPath(ctx, x, y, w, h, r);
    ctx.lineWidth = o.lw ?? OUTLINE_W;
    ctx.strokeStyle = o.stroke ?? OUTLINE;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** 스티커 버튼 몸체: 아래로 두꺼운 잉크 그림자, 눌리면 내려앉음 */
export function sticker(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string,
  pressed = false, depth = 10,
) {
  const d = pressed ? depth - 2 : 0;
  if (!pressed) box(ctx, x, y + depth, w, h, r, OUTLINE, null);
  box(ctx, x, y + d, w, h, r, fill, OUTLINE, 6);
  // 위쪽 광택
  ctx.save();
  rrPath(ctx, x, y + d, w, h, r);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  rrPath(ctx, x + 14, y + d + 9, w - 28, Math.min(16, h * 0.18), 8);
  ctx.fill();
  ctx.restore();
  return d;
}

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  weight?: number;
  stroke?: string;
  strokeW?: number;
  /** 아래쪽 잉크 그림자 두께 (로고·큰 숫자용) */
  drop?: number;
}

export function text(ctx: Ctx, s: string, x: number, y: number, o: TextOpts = {}) {
  ctx.font = `${o.weight ?? 800} ${o.size ?? 48}px ${FONT}`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  if (o.drop) {
    ctx.lineWidth = (o.strokeW ?? 10) + 2;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(s, x, y + o.drop);
    ctx.fillStyle = OUTLINE;
    ctx.fillText(s, x, y + o.drop);
  }
  if (o.stroke) {
    ctx.lineWidth = o.strokeW ?? 10;
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = o.color ?? OUTLINE;
  ctx.fillText(s, x, y);
}

export function measure(ctx: Ctx, s: string, size: number, weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  return ctx.measureText(s).width;
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function circle(ctx: Ctx, x: number, y: number, r: number, fill: string | null, stroke: string | null = OUTLINE, lw = 6) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}

export function star(ctx: Ctx, cx: number, cy: number, r: number, fill: string, lw = 7) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.5;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

export const easeOutBack = (t: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
