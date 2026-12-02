// ─────────────────────────────────────────────────────────────
// 벡터 아이콘 (이모지 대신 직접 그림 → 기기마다 모양이 같음)
// 모두 (cx, cy) 중심, s = 아이콘 크기(px), col = 선 색
// ─────────────────────────────────────────────────────────────
import type { Ctx } from './draw';

export type IconFn = (ctx: Ctx, cx: number, cy: number, s: number, col: string, accent?: string) => void;

function pen(ctx: Ctx, col: string, w: number) {
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export const iconBrush: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.rotate(-Math.PI / 4);
  pen(ctx, col, 9);
  // 손잡이
  ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, -6); ctx.stroke();
  // 쇠 부분
  ctx.strokeRect(-11, -8, 22, 14);
  // 붓털
  ctx.beginPath();
  ctx.moveTo(-14, 8);
  ctx.quadraticCurveTo(-16, 34, 0, 48);
  ctx.quadraticCurveTo(16, 34, 14, 8);
  ctx.closePath();
  if (accent) { ctx.fillStyle = accent; ctx.fill(); }
  ctx.stroke();
  ctx.restore();
};

export const iconBucket: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 9);
  ctx.save();
  ctx.rotate(-0.5);
  ctx.beginPath();
  ctx.moveTo(-30, -22); ctx.lineTo(-24, 30); ctx.quadraticCurveTo(0, 40, 24, 30); ctx.lineTo(30, -22);
  ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -22, 30, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // 쏟아지는 물감 방울
  ctx.beginPath();
  ctx.moveTo(38, -2);
  ctx.quadraticCurveTo(52, 22, 42, 34);
  ctx.quadraticCurveTo(30, 40, 30, 26);
  ctx.quadraticCurveTo(32, 14, 38, -2);
  ctx.fillStyle = accent ?? col;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

export const iconEraser: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.rotate(-Math.PI / 5);
  pen(ctx, col, 9);
  ctx.beginPath();
  ctx.roundRect(-38, -20, 76, 40, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-38, -20, 30, 40, [9, 0, 0, 9]);
  ctx.fillStyle = accent ?? col;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

export const iconUndo: IconFn = (ctx, cx, cy, s, col) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 10);
  ctx.beginPath();
  ctx.moveTo(-28, -14);
  ctx.lineTo(16, -14);
  ctx.arc(16, 10, 24, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-10, 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-12, -32); ctx.lineTo(-32, -14); ctx.lineTo(-12, 4);
  ctx.stroke();
  ctx.restore();
};

/** 겹쳐보기(투시) — 눈 */
export const iconEye: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 9);
  ctx.beginPath();
  ctx.moveTo(-44, 0);
  ctx.quadraticCurveTo(0, -44, 44, 0);
  ctx.quadraticCurveTo(0, 44, -44, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fillStyle = accent ?? col;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

export const iconDropper: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.rotate(Math.PI / 4);
  pen(ctx, col, 9);
  ctx.beginPath(); ctx.roundRect(-12, -46, 24, 26, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-18, -18); ctx.lineTo(18, -18); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9, -16); ctx.lineTo(-9, 24); ctx.lineTo(0, 44); ctx.lineTo(9, 24); ctx.lineTo(9, -16);
  ctx.stroke();
  if (accent) {
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(-5, 24); ctx.lineTo(0, 36); ctx.lineTo(5, 24); ctx.lineTo(5, 10); ctx.fill();
  }
  ctx.restore();
};

export const iconCheck: IconFn = (ctx, cx, cy, s, col) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 13);
  ctx.beginPath(); ctx.moveTo(-34, 2); ctx.lineTo(-10, 26); ctx.lineTo(36, -24); ctx.stroke();
  ctx.restore();
};

export const iconRetry: IconFn = (ctx, cx, cy, s, col) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 11);
  ctx.beginPath(); ctx.arc(0, 0, 32, -Math.PI * 0.35, Math.PI * 1.45); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -44); ctx.lineTo(24, -24); ctx.lineTo(2, -18); ctx.stroke();
  ctx.restore();
};

export const iconHome: IconFn = (ctx, cx, cy, s, col) => {
  const k = s / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 10);
  ctx.beginPath();
  ctx.moveTo(-40, -2); ctx.lineTo(0, -38); ctx.lineTo(40, -2);
  ctx.moveTo(-28, -10); ctx.lineTo(-28, 36); ctx.lineTo(28, 36); ctx.lineTo(28, -10);
  ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-10, 12, 20, 24, 4); ctx.fill();
  ctx.restore();
};

export const iconSound: IconFn = (ctx, cx, cy, s, col, accent) => {
  const k = s / 100;
  const on = accent !== 'off';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  pen(ctx, col, 9);
  ctx.beginPath();
  ctx.moveTo(-36, -14); ctx.lineTo(-18, -14); ctx.lineTo(4, -34); ctx.lineTo(4, 34); ctx.lineTo(-18, 14); ctx.lineTo(-36, 14);
  ctx.closePath();
  ctx.fill();
  if (on) {
    ctx.beginPath(); ctx.arc(8, 0, 20, -0.8, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(8, 0, 36, -0.8, 0.8); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(18, -16); ctx.lineTo(44, 16); ctx.moveTo(44, -16); ctx.lineTo(18, 16); ctx.stroke();
  }
  ctx.restore();
};
