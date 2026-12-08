// 아이리스(원형) 화면 전환: 잉크색으로 닫혔다가 다시 열림
import type { Ctx } from '../render/draw';
import { C } from '../render/theme';

export class Iris {
  private t = -1;
  private mid: (() => void) | null = null;
  private fired = false;
  private readonly dur = 0.36;
  cx = 540;
  cy = 960;

  get active() { return this.t >= 0; }

  start(onMid: () => void, cx = 540, cy = 960) {
    if (this.active) return;
    this.t = 0;
    this.mid = onMid;
    this.fired = false;
    this.cx = cx;
    this.cy = cy;
  }

  update(dt: number) {
    if (this.t < 0) return;
    this.t += dt;
    if (!this.fired && this.t >= this.dur) {
      this.fired = true;
      this.mid?.();
    }
    if (this.t >= this.dur * 2) this.t = -1;
  }

  draw(ctx: Ctx) {
    if (this.t < 0) return;
    const k = this.t < this.dur ? 1 - this.t / this.dur : (this.t - this.dur) / this.dur;
    const e = k * k;
    const R = 2300 * e;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 1080, 1920);
    ctx.arc(this.cx, this.cy, Math.max(0, R), 0, Math.PI * 2, true);
    ctx.fillStyle = C.ink;
    ctx.fill('evenodd');
    ctx.restore();
  }
}
