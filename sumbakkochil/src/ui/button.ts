// ─────────────────────────────────────────────────────────────
// 캔버스 버튼
//  - 'sticker': 밝은 바탕 + 두꺼운 잉크 그림자 (주요 행동)
//  - 'tray'   : 어두운 도구 트레이용, 선택되면 레몬색으로 떠오름
// 손가락 기준으로 판정 영역을 실제 모양보다 조금 넓게 잡음 (hitPad)
// ─────────────────────────────────────────────────────────────
import { box, rrPath, sticker, text, type Ctx } from '../render/draw';
import type { IconFn } from '../render/icons';
import { C, FONT, OUTLINE } from '../render/theme';
import { sfx } from '../audio/sfx';

export interface Pt { x: number; y: number }

export interface ButtonOpts {
  variant?: 'sticker' | 'tray';
  fill?: string;
  color?: string;
  size?: number;
  radius?: number;
  icon?: IconFn;
  iconSize?: number;
  /** 아이콘 보조색 (선택 상태에선 현재 칠 색 등) */
  accent?: () => string | undefined;
  /** 아이콘 아래 작은 글씨 */
  caption?: string;
  /** 완전 커스텀 그리기 */
  drawContent?: (ctx: Ctx, b: Button, dy: number) => void;
  silent?: boolean;
}

export class Button {
  pressed = false;
  enabled = true;
  visible = true;
  selected = false;
  hitPad = 10;

  constructor(
    public x: number, public y: number, public w: number, public h: number,
    public label: string, public onClick: () => void, public opts: ButtonOpts = {},
  ) {}

  contains(p: Pt) {
    const k = this.hitPad;
    return p.x >= this.x - k && p.x <= this.x + this.w + k && p.y >= this.y - k && p.y <= this.y + this.h + k;
  }

  draw(ctx: Ctx) {
    if (!this.visible) return;
    ctx.save();
    if (!this.enabled) ctx.globalAlpha = 0.35;
    const r = this.opts.radius ?? 30;
    let dy = 0;
    let fg: string;
    if ((this.opts.variant ?? 'sticker') === 'tray') {
      const up = this.selected;
      dy = this.pressed ? 4 : up ? -6 : 0;
      if (up) box(ctx, this.x, this.y + 8, this.w, this.h, r, '#15101f', null);
      box(ctx, this.x, this.y + dy, this.w, this.h, r, up ? C.lemon : C.ink2, up ? OUTLINE : null, 5);
      fg = up ? C.ink : C.white;
    } else {
      dy = sticker(ctx, this.x, this.y, this.w, this.h, r, this.opts.fill ?? C.white, this.pressed);
      fg = this.opts.color ?? C.ink;
    }
    if (this.opts.drawContent) {
      this.opts.drawContent(ctx, this, dy);
    } else if (this.opts.icon) {
      const s = this.opts.iconSize ?? Math.min(this.w, this.h) * 0.52;
      const hasCap = !!this.opts.caption;
      const hasLabel = !!this.label;
      if (hasLabel) {
        // 아이콘 + 글자 가로 배치
        this.opts.icon(ctx, this.x + this.h * 0.55, this.y + this.h / 2 + dy, s, fg, this.opts.accent?.());
        text(ctx, this.label, this.x + this.h * 0.55 + s * 0.6 + 10, this.y + this.h / 2 + dy + 2, {
          size: this.opts.size ?? 44, color: fg, align: 'left', weight: 900,
        });
      } else {
        this.opts.icon(ctx, this.x + this.w / 2, this.y + this.h / 2 + dy - (hasCap ? 12 : 0), s, fg, this.opts.accent?.());
        if (hasCap) text(ctx, this.opts.caption!, this.x + this.w / 2, this.y + this.h - 20 + dy, { size: 24, color: fg, weight: 800 });
      }
    } else {
      text(ctx, this.label, this.x + this.w / 2, this.y + this.h / 2 + dy + 3, {
        size: this.opts.size ?? 46, color: fg, weight: 900,
      });
    }
    ctx.restore();
  }
}

/** 여러 버튼의 입력 처리를 묶음 (버튼을 누른 손가락 id를 기억) */
export class ButtonGroup {
  list: Button[] = [];
  private owner: number | null = null;

  add<T extends Button>(b: T): T { this.list.push(b); return b; }

  /** 버튼 위에서 눌렸으면 true (게임 입력으로 넘기지 않음) */
  down(p: Pt, id = 0): boolean {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (b.visible && b.enabled && b.contains(p)) {
        b.pressed = true;
        this.owner = id;
        return true;
      }
    }
    return false;
  }

  owns(id: number) { return this.owner === id; }

  move(p: Pt, id = 0) {
    if (this.owner !== id) return;
    for (const b of this.list) if (b.pressed && !b.contains(p)) b.pressed = false;
  }

  up(p: Pt, id = 0): boolean {
    if (this.owner !== id) return false;
    this.owner = null;
    let hit = false;
    for (const b of this.list) {
      if (b.pressed) {
        b.pressed = false;
        if (b.contains(p) && b.enabled) {
          hit = true;
          if (!b.opts.silent) sfx.tap();
          b.onClick();
        }
      }
    }
    return hit;
  }

  draw(ctx: Ctx) { for (const b of this.list) b.draw(ctx); }
}

/** 반투명 잉크 알약 모양 안내 문구 */
export function pill(ctx: Ctx, s: string, cx: number, cy: number, size = 34, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${size}px ${FONT}`;
  const w = Math.min(1020, ctx.measureText(s).width + 70);
  const h = size + 34;
  rrPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(42,35,64,0.88)';
  ctx.fill();
  text(ctx, s, cx, cy + 2, { size, color: C.white });
  ctx.restore();
}
