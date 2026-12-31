// 화면 효과: 칼정차 꽃가루 + 번쩍
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
}

const COLORS = ['#ffd400', '#2bd47d', '#ffffff', '#ff7a59', '#36c5ff', '#ff5cbf'];

export class Fx {
  private bits: Bit[] = [];
  private flash = 0;

  burst(x: number, y: number, n: number): void {
    this.flash = 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 220 + Math.random() * 520;
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 260,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 14,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        color: COLORS[i % COLORS.length],
        life: 1.4 + Math.random() * 0.8,
      });
    }
  }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt * 5);
    for (const b of this.bits) {
      b.vy += 900 * dt;
      b.vx *= Math.pow(0.35, dt);
      b.vy *= Math.pow(0.55, dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      b.life -= dt;
    }
    if (this.bits.length) this.bits = this.bits.filter((b) => b.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,250,220,${this.flash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }
    for (const b of this.bits) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2)) + 1);
      ctx.restore();
    }
  }
}
