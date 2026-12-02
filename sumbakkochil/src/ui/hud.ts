// 떠 있는 HUD: 왼쪽 위 스테이지 칩 / 오른쪽 위 타이머 다이얼
import { box, circle, text, type Ctx } from '../render/draw';
import { C, FONT, OUTLINE } from '../render/theme';

export const HUD_TOP = 34;

export function drawStageChip(ctx: Ctx, title: string, phase: string, phaseColor: string) {
  ctx.font = `900 30px ${FONT}`;
  const w = Math.max(260, ctx.measureText(title).width + 56);
  box(ctx, 28, HUD_TOP + 6, w, 62, 31, '#15101f', null);
  box(ctx, 28, HUD_TOP, w, 62, 31, C.ink, null);
  text(ctx, title, 56, HUD_TOP + 33, { size: 30, color: C.white, align: 'left', weight: 900 });
  const pw = 230;
  box(ctx, 40, HUD_TOP + 76, pw, 50, 25, phaseColor, OUTLINE, 5);
  text(ctx, phase, 40 + pw / 2, HUD_TOP + 102, { size: 28, weight: 900 });
}

/** 토마토 타이머 느낌의 원형 다이얼. 5초 이하면 빨갛게 떨림 */
export function drawTimer(ctx: Ctx, timeLeft: number, total: number, t: number) {
  const cx = 984, cy = HUD_TOP + 62, r = 62;
  const danger = timeLeft <= 5;
  const shake = danger ? Math.sin(t * 40) * 3 : 0;
  ctx.save();
  ctx.translate(cx + shake, cy);
  circle(ctx, 0, 8, r, OUTLINE, null);
  circle(ctx, 0, 0, r, C.white, OUTLINE, 6);
  const frac = Math.max(0, Math.min(1, timeLeft / total));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r - 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  ctx.closePath();
  ctx.fillStyle = danger ? C.coral : frac > 0.5 ? C.mint : C.lemon;
  ctx.fill();
  // 꼭지
  box(ctx, -12, -r - 16, 24, 18, 6, C.leaf, OUTLINE, 5);
  const pulse = danger ? 1 + 0.1 * Math.max(0, Math.sin(t * 2 * Math.PI)) : 1;
  ctx.scale(pulse, pulse);
  text(ctx, String(Math.ceil(timeLeft)), 0, 4, { size: 56, weight: 900, color: C.ink, stroke: C.white, strokeW: 12 });
  ctx.restore();
}
