// 상점/노선 카드용 작은 열차 그림 (선두차 측면)
import type { Skin } from './themes';

export function drawTrainPreview(canvas: HTMLCanvasElement, skin: Skin, lineColor: string, locked = false): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 160;
  const h = canvas.clientHeight || 60;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const stripe = skin.useLineColor ? lineColor : skin.stripe;
  const u = h / 4.6; // 1m
  const base = h - u * 0.5;
  const x0 = w * 0.04;
  const x1 = w * 0.96;
  const top = base - u * 3.75;
  const bot = base - u * 0.85;
  if (locked) ctx.globalAlpha = 0.35;
  // 레일
  ctx.fillStyle = '#5b6370';
  ctx.fillRect(0, base, w, u * 0.12);
  // 바퀴
  ctx.fillStyle = '#1d2024';
  for (const fx of [0.18, 0.3, 0.68, 0.8]) {
    ctx.beginPath();
    ctx.arc(x0 + (x1 - x0) * fx, base - u * 0.42, u * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  // 차체
  ctx.fillStyle = skin.body;
  ctx.beginPath();
  ctx.moveTo(x0, top + u * 0.2);
  ctx.quadraticCurveTo(x0, top, x0 + u * 0.3, top);
  ctx.lineTo(x1 - u * 1.1, top);
  ctx.quadraticCurveTo(x1 - u * 0.35, top + u * 0.1, x1 - u * 0.1, top + u * 1.2);
  ctx.lineTo(x1, bot - u * 0.4);
  ctx.quadraticCurveTo(x1, bot, x1 - u * 0.3, bot);
  ctx.lineTo(x0, bot);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = skin.bodyShade;
  ctx.fillRect(x0, base - u * 1.25, x1 - x0 - u * 0.3, u * 0.4);
  ctx.fillStyle = stripe;
  ctx.fillRect(x0, base - u * 1.75, x1 - x0 - u * 0.1, u * 0.32);
  ctx.fillStyle = skin.stripe2;
  ctx.fillRect(x0, base - u * 3.2, x1 - x0 - u * 0.9, u * 0.1);
  // 창문 / 문
  ctx.fillStyle = skin.window;
  const doorW = u * 1.4;
  const doors = [0.22, 0.55];
  for (const d of doors) {
    const dx = x0 + (x1 - x0) * d;
    ctx.fillStyle = skin.bodyShade;
    ctx.fillRect(dx, base - u * 3.25, doorW, u * 2.1);
    ctx.fillStyle = skin.window;
    ctx.fillRect(dx + u * 0.12, base - u * 3.0, doorW / 2 - u * 0.2, u * 0.9);
    ctx.fillRect(dx + doorW / 2 + u * 0.08, base - u * 3.0, doorW / 2 - u * 0.2, u * 0.9);
  }
  ctx.fillStyle = skin.window;
  ctx.fillRect(x0 + u * 0.4, base - u * 3.05, (x1 - x0) * 0.22 - u * 0.6, u * 1.1);
  ctx.fillRect(x0 + (x1 - x0) * 0.22 + doorW + u * 0.25, base - u * 3.05, (x1 - x0) * 0.33 - doorW - u * 0.5, u * 1.1);
  // 운전실 창
  ctx.beginPath();
  ctx.moveTo(x1 - u * 1.9, base - u * 3.15);
  ctx.lineTo(x1 - u * 1.0, base - u * 3.15);
  ctx.quadraticCurveTo(x1 - u * 0.4, base - u * 2.9, x1 - u * 0.22, base - u * 2.2);
  ctx.lineTo(x1 - u * 1.9, base - u * 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(x1 - u * 0.2, base - u * 1.45, u * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}
