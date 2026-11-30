// 파티클 시스템: 고정 크기 풀(pool)을 재사용해서 GC와 프레임 드랍을 막는다.
// 저사양 아이폰을 고려해 동시 파티클 수를 MAX로 제한.
import { rand } from './math';

export type ParticleKind = 'dot' | 'spark' | 'ring' | 'heart' | 'star';

interface P {
  alive: boolean;
  kind: ParticleKind;
  x: number; y: number;
  vx: number; vy: number;
  g: number; // 중력
  drag: number;
  life: number; max: number;
  size: number;
  color: string;
  rot: number; vr: number;
}

const MAX = 120;

/** 전역 품질 (app 이 프레임 시간을 보고 자동으로 낮춘다) */
export const particleQuality = { value: 1 };

export class Particles {
  private pool: P[] = [];
  /** 품질 설정 (0.5 = 절반만 생성). 성능이 떨어지면 낮춘다 */
  quality = 1;

  constructor() {
    for (let i = 0; i < MAX; i++) {
      this.pool.push({ alive: false, kind: 'dot', x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0, max: 1, size: 1, color: '#fff', rot: 0, vr: 0 });
    }
  }

  private take(): P | null {
    for (const p of this.pool) if (!p.alive) return p;
    return null; // 꽉 차면 그냥 생략 (프레임 우선)
  }

  emit(kind: ParticleKind, x: number, y: number, o: Partial<Omit<P, 'alive' | 'kind' | 'x' | 'y'>> = {}) {
    const p = this.take();
    if (!p) return;
    p.alive = true;
    p.kind = kind;
    p.x = x; p.y = y;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0;
    p.g = o.g ?? 0; p.drag = o.drag ?? 2;
    p.max = p.life = o.max ?? 0.6;
    p.size = o.size ?? 4;
    p.color = o.color ?? '#fff';
    p.rot = o.rot ?? rand(0, Math.PI * 2);
    p.vr = o.vr ?? rand(-4, 4);
  }

  /** 원형으로 퍼지는 버스트 */
  burst(kind: ParticleKind, x: number, y: number, n: number, speed: number, colors: string[], size = 4, max = 0.6, g = 0) {
    const count = Math.max(1, Math.round(n * this.quality * particleQuality.value));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
      const s = speed * rand(0.55, 1.1);
      this.emit(kind, x, y, {
        vx: Math.cos(a) * s, vy: Math.sin(a) * s, g,
        size: size * rand(0.7, 1.2), color: colors[i % colors.length], max: max * rand(0.8, 1.2),
      });
    }
  }

  ring(x: number, y: number, size: number, color: string, max = 0.4) {
    this.emit('ring', x, y, { size, color, max, drag: 0, vr: 0 });
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  get count() {
    let n = 0;
    for (const p of this.pool) if (p.alive) n++;
    return n;
  }

  clear() {
    for (const p of this.pool) p.alive = false;
  }

  render(ctx: CanvasRenderingContext2D) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      const t = p.life / p.max; // 1 → 0
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      switch (p.kind) {
        case 'dot':
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'ring': {
          const r = p.size * (1.15 - t * 0.9) + 2;
          ctx.lineWidth = 3 * t + 0.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'spark': {
          // 4갈래 반짝이
          const s = p.size * (0.5 + 0.5 * Math.sin(t * Math.PI));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.lineTo(Math.cos(a) * s * 2, Math.sin(a) * s * 2);
            ctx.lineTo(Math.cos(a + Math.PI / 4) * s * 0.45, Math.sin(a + Math.PI / 4) * s * 0.45);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'heart': {
          const s = p.size;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot * 0.2);
          ctx.beginPath();
          ctx.moveTo(0, s * 0.35);
          ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.45, -s, 0, -s * 0.45);
          ctx.bezierCurveTo(s * 0.45, -s, s, -s * 0.3, 0, s * 0.35);
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'star': {
          const s = p.size;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 ? s * 0.45 : s;
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}
