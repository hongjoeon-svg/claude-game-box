// 둥근 파스텔 버튼 + 버튼 묶음(입력 처리 포함)
import type { Pointer } from '../core/app';
import { Spring } from '../core/math';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { C, card, rr, text } from './draw';

export interface ButtonOpts {
  x: number; y: number; w: number; h: number;
  label: string;
  color?: string;
  textColor?: string;
  size?: number;
  /** 라벨 앞에 그릴 아이콘 (직접 그리기) */
  icon?: (ctx: CanvasRenderingContext2D, x: number, y: number) => void;
  sub?: string;
  onTap: () => void;
  visible?: () => boolean;
  enabled?: () => boolean;
  /** 눈에 띄게 살짝 숨쉬는 애니메이션 */
  pulse?: boolean;
  radius?: number;
}

export class Button {
  o: ButtonOpts;
  private sq = new Spring(1, 1, 700, 18);
  pressedBy = -1;
  constructor(o: ButtonOpts) {
    this.o = o;
  }
  get visible() { return this.o.visible ? this.o.visible() : true; }
  get enabled() { return this.o.enabled ? this.o.enabled() : true; }
  hit(x: number, y: number) {
    const { o } = this;
    const pad = 4;
    return x >= o.x - pad && x <= o.x + o.w + pad && y >= o.y - pad && y <= o.y + o.h + pad;
  }
  press() {
    this.sq.target = 0.92;
  }
  release() {
    this.sq.target = 1;
    this.sq.v += 3;
  }
  update(dt: number) {
    this.sq.update(dt);
  }
  render(ctx: CanvasRenderingContext2D, time: number) {
    if (!this.visible) return;
    const { o } = this;
    const en = this.enabled;
    let s = this.sq.x;
    if (o.pulse && en) s *= 1 + Math.sin(time * 4) * 0.025;
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(-cx, -cy);
    ctx.globalAlpha = en ? 1 : 0.45;
    const col = o.color ?? C.pink;
    card(ctx, o.x, o.y, o.w, o.h, o.radius ?? Math.min(18, o.h / 2), col, 'rgba(120,70,100,0.22)', 4);
    // 윗면 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    rr(ctx, o.x + 5, o.y + 3, o.w - 10, o.h * 0.38, Math.min(12, o.h / 3));
    ctx.fill();
    const tc = o.textColor ?? '#fff';
    const size = o.size ?? 17;
    const ly = o.sub ? cy - 7 : cy + 1;
    if (o.icon) {
      ctx.font = `800 ${size}px sans-serif`;
      const tw = o.label ? ctx.measureText(o.label).width : 0;
      const ix = o.label ? cx - tw / 2 - 12 : cx;
      o.icon(ctx, ix, ly);
      if (o.label) text(ctx, o.label, cx + 12, ly, size, tc);
    } else {
      text(ctx, o.label, cx, ly, size, tc);
    }
    if (o.sub) text(ctx, o.sub, cx, cy + 12, 11, tc, 'center', 700);
    ctx.restore();
  }
}

/** 씬에서 버튼들을 한 번에 관리 */
export class ButtonSet {
  list: Button[] = [];
  add(o: ButtonOpts) {
    const b = new Button(o);
    this.list.push(b);
    return b;
  }
  /** 눌린 버튼이 있으면 true (씬의 다른 입력 처리를 막기 위해) */
  down(p: Pointer) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (b.visible && b.hit(p.x, p.y)) {
        if (b.enabled) {
          b.pressedBy = p.id;
          b.press();
          haptics.selection();
        }
        return true;
      }
    }
    return false;
  }
  up(p: Pointer) {
    for (const b of this.list) {
      if (b.pressedBy !== p.id) continue;
      b.pressedBy = -1;
      b.release();
      if (b.hit(p.x, p.y) && b.visible && b.enabled) {
        sfx.play('tap');
        b.o.onTap();
      }
      return true;
    }
    return false;
  }
  update(dt: number) {
    this.list.forEach((b) => b.update(dt));
  }
  render(ctx: CanvasRenderingContext2D, time: number) {
    this.list.forEach((b) => b.render(ctx, time));
  }
}
