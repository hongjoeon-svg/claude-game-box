// 상단 공용 UI: 코인 표시, 뒤로 버튼
import { C, card, coinIcon, text } from './draw';

/** 코인 알약. bump(0~1)로 획득 시 통통 튀는 효과 */
export function coinPill(ctx: CanvasRenderingContext2D, x: number, y: number, coins: number, bump = 0, align: 'left' | 'right' = 'left') {
  const label = coins.toLocaleString('ko-KR');
  ctx.font = `900 16px sans-serif`;
  const w = Math.max(84, ctx.measureText(label).width + 52);
  const left = align === 'left' ? x : x - w;
  const s = 1 + bump * 0.12;
  ctx.save();
  ctx.translate(left + w / 2, y + 18);
  ctx.scale(s, s);
  ctx.translate(-(left + w / 2), -(y + 18));
  card(ctx, left, y, w, 36, 18, '#ffffff', 'rgba(160,110,140,0.2)', 3);
  coinIcon(ctx, left + 20, y + 18, 11);
  text(ctx, label, left + 38, y + 19, 16, '#c98a0c', 'left', 900);
  ctx.restore();
}

export function backArrow(ctx: CanvasRenderingContext2D, x: number, y: number, color: string = C.ink) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 8);
  ctx.lineTo(x - 4, y);
  ctx.lineTo(x + 4, y + 8);
  ctx.stroke();
}

export function gearIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string = C.ink) {
  ctx.fillStyle = color;
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.5, -11, 5, 6);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
