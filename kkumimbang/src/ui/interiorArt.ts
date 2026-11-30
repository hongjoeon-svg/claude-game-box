// 가게 인테리어 그림 (벽지·바닥·소품)
import { interiorDef } from '../data/interior';
import { heartPath, rr, starPath } from './draw';

export function drawWall(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number) {
  const d = interiorDef(id);
  const [a, b] = d.colors;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = a;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = b;
  switch (id) {
    case 'wall_cream':
      for (let yy = y + 14; yy < y + h; yy += 36)
        for (let xx = x + ((yy - y) % 72 ? 18 : 0); xx < x + w; xx += 36) {
          ctx.beginPath(); ctx.arc(xx, yy, 3, 0, Math.PI * 2); ctx.fill();
        }
      break;
    case 'wall_strawberry':
      for (let xx = x; xx < x + w; xx += 40) ctx.fillRect(xx, y, 18, h);
      break;
    case 'wall_mint':
      for (let yy = y + 12, r = 0; yy < y + h; yy += 30, r++)
        for (let xx = x + (r % 2 ? 15 : 0); xx < x + w + 15; xx += 30) {
          ctx.beginPath(); ctx.arc(xx, yy, 6, 0, Math.PI * 2); ctx.fill();
        }
      break;
    case 'wall_lilac':
      ctx.globalAlpha = 0.6;
      for (let xx = x; xx < x + w; xx += 44) ctx.fillRect(xx, y, 22, h);
      for (let yy = y; yy < y + h; yy += 44) ctx.fillRect(x, yy, w, 22);
      ctx.globalAlpha = 1;
      break;
    case 'wall_night':
      for (let i = 0; i < 40; i++) {
        const sx = x + ((i * 97) % w), sy = y + ((i * 53) % h);
        starPath(ctx, sx, sy, i % 3 ? 3 : 6, 0.45);
        ctx.fill();
      }
      break;
  }
  ctx.restore();
}

export function drawFloor(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number) {
  const d = interiorDef(id);
  const [a, b] = d.colors;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = a;
  ctx.fillRect(x, y, w, h);
  switch (id) {
    case 'floor_wood':
      ctx.strokeStyle = b;
      ctx.lineWidth = 3;
      for (let yy = y + 26, r = 0; yy < y + h; yy += 30, r++) {
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
        for (let xx = x + (r % 2 ? 50 : 0); xx < x + w; xx += 100) {
          ctx.beginPath(); ctx.moveTo(xx, yy - 30); ctx.lineTo(xx, yy); ctx.stroke();
        }
      }
      break;
    case 'floor_tile':
      ctx.fillStyle = b;
      for (let yy = y, r = 0; yy < y + h; yy += 36, r++)
        for (let xx = x + (r % 2 ? 36 : 0); xx < x + w; xx += 72) ctx.fillRect(xx, yy, 36, 36);
      break;
    case 'floor_carpet':
      ctx.fillStyle = b;
      for (let yy = y + 10; yy < y + h; yy += 14)
        for (let xx = x + ((yy / 14) % 2 ? 7 : 0); xx < x + w; xx += 14) {
          ctx.beginPath(); ctx.arc(xx, yy, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      break;
  }
  // 벽과 만나는 그림자
  const g = ctx.createLinearGradient(0, y, 0, y + 30);
  g.addColorStop(0, 'rgba(110,60,90,0.18)');
  g.addColorStop(1, 'rgba(110,60,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, 30);
  ctx.restore();
}

/** 소품. (x,y)=바닥 중심, s=크기, t=시간 */
export function drawProp(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fs = (fill: string, stroke: string, lw = 3) => {
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke();
  };
  switch (id) {
    case 'prop_plant': {
      ctx.beginPath(); ctx.moveTo(-22, -34); ctx.lineTo(22, -34); ctx.lineTo(16, 0); ctx.lineTo(-16, 0); ctx.closePath();
      fs('#ffb3cf', '#e5799f');
      const sway = Math.sin(t * 1.5) * 0.06;
      ctx.rotate(sway);
      const leaf = (a: number, l: number) => {
        ctx.save(); ctx.translate(0, -34); ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(0, -l / 2, l * 0.32, l / 2, 0, 0, Math.PI * 2);
        fs('#7fd18b', '#4ea85c'); ctx.restore();
      };
      leaf(-0.7, 44); leaf(0.7, 44); leaf(-0.2, 56); leaf(0.25, 50);
      break;
    }
    case 'prop_lamp': {
      ctx.fillStyle = 'rgba(255,240,170,0.25)';
      ctx.beginPath(); ctx.arc(0, -40, 46 + Math.sin(t * 2) * 3, 0, Math.PI * 2); ctx.fill();
      rr(ctx, -6, -22, 12, 22, 4); fs('#ffd3e2', '#e5a0bb');
      ctx.beginPath();
      ctx.arc(-14, -36, 14, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(0, -48, 16, Math.PI, Math.PI * 2);
      ctx.arc(14, -36, 14, Math.PI * 1.5, Math.PI * 0.5);
      ctx.closePath();
      fs('#fff6c9', '#f0d270');
      ctx.fillStyle = '#5b4560';
      ctx.beginPath(); ctx.arc(-5, -38, 2, 0, Math.PI * 2); ctx.arc(5, -38, 2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'prop_neon': {
      const flick = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 2.3);
      ctx.globalAlpha = 0.35 * flick;
      ctx.fillStyle = '#ff6fa8';
      heartPath(ctx, 0, -30, 90); ctx.fill();
      ctx.globalAlpha = 1;
      heartPath(ctx, 0, -30, 64);
      ctx.lineWidth = 7; ctx.strokeStyle = `rgba(255,111,168,${flick})`; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
      break;
    }
    case 'prop_doll': {
      const c = '#d2a274', l = '#93683f';
      ctx.beginPath(); ctx.ellipse(0, -16, 20, 17, 0, 0, Math.PI * 2); fs(c, l);
      ctx.beginPath(); ctx.arc(-15, -46, 7, 0, Math.PI * 2); fs(c, l);
      ctx.beginPath(); ctx.arc(15, -46, 7, 0, Math.PI * 2); fs(c, l);
      ctx.beginPath(); ctx.arc(0, -38, 18, 0, Math.PI * 2); fs(c, l);
      ctx.beginPath(); ctx.ellipse(0, -32, 7, 5, 0, 0, Math.PI * 2); ctx.fillStyle = '#f5dcc0'; ctx.fill();
      ctx.fillStyle = '#5b4560';
      ctx.beginPath(); ctx.arc(-6, -40, 2, 0, Math.PI * 2); ctx.arc(6, -40, 2, 0, Math.PI * 2); ctx.arc(0, -34, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8fb8';
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(-10, -26); ctx.lineTo(-10, -14); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(10, -26); ctx.lineTo(10, -14); ctx.closePath(); ctx.fill();
      break;
    }
  }
  ctx.restore();
}
