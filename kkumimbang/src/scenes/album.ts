// 앨범: 완성작 그리드 → 탭하면 크게 보기 + 이미지 저장/공유
import { app, W, H, type Pointer, type Scene } from '../core/app';
import { clamp, Spring } from '../core/math';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { renderDesign, type Design } from '../game/design';
import { saveOrShare } from '../game/exportImage';
import { game } from '../game/state';
import { ButtonSet } from '../ui/button';
import { customerDef } from '../ui/customers';
import { C, card, softStar, text } from '../ui/draw';
import { backArrow } from '../ui/hud';

const TOP = 84;
const COLS = 3;
const CW = 112, CH = 176, GX = 9, GY = 12;
const X0 = (W - (CW * COLS + GX * (COLS - 1))) / 2;

export class AlbumScene implements Scene {
  private scroll = 0;
  private vel = 0;
  private drag: { id: number; y0: number; s0: number; moved: boolean; lastY: number; lastT: number } | null = null;
  private time = 0;
  private open: Design | null = null;
  private openSpring = new Spring(0, 0, 300, 18);
  private buttons = new ButtonSet();
  private toast: { msg: string; t: number } | null = null;
  private backPressed = false;
  private saving = false;

  constructor() {
    this.buttons.add({
      x: 40, y: 724, w: W - 80, h: 52, label: '이미지로 저장 · 공유', size: 16, color: C.pinkDeep,
      enabled: () => !this.saving,
      onTap: () => this.save(),
    });
    this.buttons.add({
      x: 40, y: 786, w: W - 80, h: 42, label: '닫기', size: 15, color: '#ffffff', textColor: C.ink,
      onTap: () => this.close(),
    });
  }

  /** 최신순 */
  private list() {
    return game.data.album.slice().reverse();
  }

  enter() {
    this.scroll = 0;
    this.vel = 0;
    this.open = null;
    this.openSpring.kick(0, 0);
    this.openSpring.target = 0;
  }

  private async save() {
    if (!this.open) return;
    this.saving = true;
    sfx.play('shutter');
    haptics.medium();
    const msg = await saveOrShare(this.open);
    this.saving = false;
    this.toast = { msg, t: 2.2 };
  }

  private close() {
    this.openSpring.target = 0;
    setTimeout(() => {
      if (this.openSpring.target === 0) this.open = null;
    }, 220);
  }

  private maxScroll() {
    const rows = Math.ceil(this.list().length / COLS);
    return Math.max(0, rows * (CH + GY) + 24 - (H - TOP));
  }

  update(dt: number) {
    this.time += dt;
    this.openSpring.update(dt);
    this.buttons.update(dt);
    if (!this.drag) {
      this.scroll += this.vel * dt;
      this.vel *= Math.exp(-4 * dt);
      const max = this.maxScroll();
      if (this.scroll < 0) { this.scroll *= 1 - Math.min(1, dt * 12); this.vel = 0; }
      if (this.scroll > max) { this.scroll += (max - this.scroll) * Math.min(1, dt * 12); this.vel = 0; }
    }
    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = '#f6f0ff';
    ctx.fillRect(0, 0, W, H);
    const list = this.list();
    const pr = app.pixelRatio;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP, W, H - TOP);
    ctx.clip();
    list.forEach((d, i) => {
      const x = X0 + (i % COLS) * (CW + GX), y = TOP + 12 + Math.floor(i / COLS) * (CH + GY) - this.scroll;
      if (y > H || y + CH < TOP) return;
      card(ctx, x, y, CW, CH, 18, '#ffffff', 'rgba(130,100,170,0.16)', 4);
      renderDesign(ctx, d, x + CW / 2, y + 74, 0.27, pr);
      const stars = d.stars ?? 0;
      for (let k = 0; k < 5; k++) softStar(ctx, x + CW / 2 + (k - 2) * 15, y + 150, 6.5, k < stars ? '#ffd34d' : '#eadcf0');
      text(ctx, d.customer ? customerDef(d.customer).name : '', x + CW / 2, y + 165, 10, C.inkSoft, 'center', 700);
    });
    ctx.restore();

    if (!list.length) {
      text(ctx, '아직 완성작이 없어요', W / 2, 360, 17, C.inkSoft);
      text(ctx, '손님 주문을 납품하면 여기에 모여요', W / 2, 390, 13, C.inkSoft, 'center', 700);
    }

    // 헤더
    ctx.fillStyle = '#f6f0ff';
    ctx.fillRect(0, 0, W, TOP);
    card(ctx, 14, 14, 44, 38, 16, '#ffffff', 'rgba(130,100,170,0.2)', this.backPressed ? 1 : 3);
    backArrow(ctx, 36, 33);
    text(ctx, '앨범', W / 2, 34, 20);
    text(ctx, `${list.length}개`, W - 24, 34, 13, C.inkSoft, 'right', 800);
    text(ctx, '탭하면 크게 보고 이미지로 저장할 수 있어요', W / 2, 66, 11.5, C.inkSoft, 'center', 700);

    // 크게 보기
    const o = this.openSpring.x;
    if (this.open && o > 0.01) {
      ctx.globalAlpha = clamp(o, 0, 1);
      ctx.fillStyle = 'rgba(70,50,80,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(W / 2, 380);
      const s = 0.6 + 0.4 * o;
      ctx.scale(s, s);
      card(ctx, -150, -320, 300, 640, 34, '#ffffff', 'rgba(0,0,0,0.12)', 6);
      renderDesign(ctx, this.open, 0, -40, 1.2, pr * s);
      const stars = this.open.stars ?? 0;
      for (let k = 0; k < 5; k++) softStar(ctx, (k - 2) * 40, 254, 15, k < stars ? '#ffd34d' : '#eadcf0', k < stars ? '#f2a91f' : undefined);
      const dt = this.open.date ? new Date(this.open.date) : null;
      const who = this.open.customer ? customerDef(this.open.customer).name : '';
      text(ctx, `${who}${dt ? ` · ${dt.getMonth() + 1}월 ${dt.getDate()}일` : ''}`, 0, 290, 13, C.inkSoft, 'center', 800);
      ctx.restore();
      ctx.globalAlpha = clamp(o, 0, 1);
      this.buttons.render(ctx, this.time);
      ctx.globalAlpha = 1;
    }

    if (this.toast) {
      ctx.globalAlpha = Math.min(1, this.toast.t * 3);
      card(ctx, W / 2 - 130, 668, 260, 36, 18, 'rgba(91,69,96,0.92)', 'rgba(0,0,0,0)', 0);
      text(ctx, this.toast.msg, W / 2, 686, 13.5, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  pointerDown(p: Pointer) {
    if (this.open) {
      this.buttons.down(p);
      return;
    }
    if (p.y < TOP) {
      if (p.x < 70 && p.y < 60) this.backPressed = true;
      return;
    }
    this.drag = { id: p.id, y0: p.y, s0: this.scroll, moved: false, lastY: p.y, lastT: performance.now() };
    this.vel = 0;
  }

  pointerMove(p: Pointer) {
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    if (Math.abs(p.y - d.y0) > 8) d.moved = true;
    if (!d.moved) return;
    let s = d.s0 - (p.y - d.y0);
    const max = this.maxScroll();
    if (s < 0) s *= 0.4;
    if (s > max) s = max + (s - max) * 0.4;
    this.scroll = s;
    const now = performance.now();
    this.vel = clamp(-(p.y - d.lastY) / (Math.max(1, now - d.lastT) / 1000), -3000, 3000);
    d.lastY = p.y;
    d.lastT = now;
  }

  pointerUp(p: Pointer) {
    if (this.open) {
      if (!this.buttons.up(p) && (p.y < 60 || p.y > 830)) this.close();
      return;
    }
    if (this.backPressed) {
      this.backPressed = false;
      if (p.x < 80 && p.y < 70) {
        sfx.play('tap');
        app.go('shop');
      }
      return;
    }
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    this.drag = null;
    if (d.moved) return;
    const list = this.list();
    list.forEach((item, i) => {
      const x = X0 + (i % COLS) * (CW + GX), y = TOP + 12 + Math.floor(i / COLS) * (CH + GY) - this.scroll;
      if (p.x >= x && p.x <= x + CW && p.y >= y && p.y <= y + CH) {
        this.open = item;
        this.openSpring.kick(0, 0);
        this.openSpring.target = 1;
        sfx.play('place');
        haptics.light();
      }
    });
  }
}
