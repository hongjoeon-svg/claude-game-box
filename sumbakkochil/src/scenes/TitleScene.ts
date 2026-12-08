// ─────────────────────────────────────────────────────────────
// 타이틀: 로고 + "반쯤 숨은" 말랑이로 게임 내용을 한눈에 보여줌
// ─────────────────────────────────────────────────────────────
import { sfx } from '../audio/sfx';
import { STAGES } from '../data/stages';
import { BOX_H, BOX_W, drawFace, POSES, renderJellyBase, renderOutline } from '../render/character';
import { box, makeCanvas, rrPath, text, type Ctx } from '../render/draw';
import { iconSound } from '../render/icons';
import { renderMap } from '../render/maps';
import { C, OUTLINE } from '../render/theme';
import { getSave, persist } from '../storage/storage';
import { Button, ButtonGroup, type Pt } from '../ui/button';
import { Iris } from '../ui/transition';
import { GameScene } from './game/GameScene';
import type { Scene, SceneHost } from './scene';

const PANEL = { x: 250, y: 690, w: 580, h: 600 };
const STRIPE = 46;
const STRIPES = [C.mint, C.lemonLight];

export class TitleScene implements Scene {
  private t = 0;
  private bg: HTMLCanvasElement;
  private mascot: HTMLCanvasElement;
  private outlineHalf: HTMLCanvasElement;
  private buttons = new ButtonGroup();
  private iris = new Iris();

  constructor(private host: SceneHost) {
    const st = STAGES[0];
    this.bg = renderMap(st.mapId, st.detail, st.seed);
    const pose = POSES.stand;
    // 마스코트: 오른쪽 절반을 뒤 패널 줄무늬와 똑같이 칠해 "반쯤 사라진" 상태
    const my = PANEL.y + PANEL.h - BOX_H - 40;
    const [m, ctx] = makeCanvas(BOX_W * 2, BOX_H * 2);
    ctx.scale(2, 2);
    ctx.drawImage(renderJellyBase(pose, 2), 0, 0, BOX_W, BOX_H);
    ctx.save();
    ctx.clip(pose.path);
    for (let y = PANEL.y - my - STRIPE * 2; y < BOX_H; y += STRIPE) {
      const idx = Math.floor((y + my - PANEL.y) / STRIPE);
      ctx.fillStyle = STRIPES[((idx % 2) + 2) % 2];
      ctx.fillRect(BOX_W / 2, y, BOX_W / 2, STRIPE);
    }
    ctx.restore();
    this.mascot = m;
    // 외곽선은 왼쪽(안 칠한 쪽)에만
    const ol = renderOutline(pose, 2, 6, 10);
    const [oh, octx] = makeCanvas(ol.width, ol.height);
    octx.drawImage(ol, 0, 0);
    octx.globalCompositeOperation = 'destination-in';
    const g = octx.createLinearGradient(0, 0, ol.width, 0);
    g.addColorStop(0, '#000'); g.addColorStop(0.47, '#000'); g.addColorStop(0.56, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.fillRect(0, 0, ol.width, ol.height);
    this.outlineHalf = oh;

    this.buttons.add(new Button(200, 1430, 680, 150, '시작하기', () => {
      sfx.whoosh();
      this.iris.start(() => this.host.go(new GameScene(this.host, STAGES[0])));
    }, { fill: C.lemon, size: 64, radius: 44 }));
    this.buttons.add(new Button(944, 40, 108, 108, '', () => {
      const s = getSave().settings;
      s.sound = !s.sound;
      sfx.enabled = s.sound;
      void persist();
    }, { fill: C.white, icon: iconSound, iconSize: 56, radius: 54, accent: () => (getSave().settings.sound ? 'on' : 'off') }));
  }

  update(dt: number) { this.t += dt; this.iris.update(dt); }

  render(ctx: Ctx) {
    ctx.drawImage(this.bg, 0, 0);
    ctx.fillStyle = 'rgba(255,248,239,0.86)';
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,184,204,0.35)';
    ctx.lineWidth = 30;
    for (let i = -1920; i < 1080; i += 100) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 1920, 1920); ctx.stroke();
    }
    ctx.restore();

    this.drawLogo(ctx);

    // 줄무늬 패널 + 반쯤 숨은 말랑이
    const P = PANEL;
    box(ctx, P.x, P.y + 12, P.w, P.h, 40, OUTLINE, null);
    ctx.save();
    rrPath(ctx, P.x, P.y, P.w, P.h, 40);
    ctx.clip();
    for (let y = P.y, i = 0; y < P.y + P.h; y += STRIPE, i++) {
      ctx.fillStyle = STRIPES[i % 2];
      ctx.fillRect(P.x, y, P.w, STRIPE);
    }
    // 몸은 줄무늬와 딱 맞아야 하므로 고정, 얼굴만 살짝 두리번
    const mx = 540 - BOX_W / 2, my = P.y + P.h - BOX_H - 40;
    ctx.drawImage(this.outlineHalf, mx - 10, my - 10, BOX_W + 20, BOX_H + 20);
    ctx.drawImage(this.mascot, mx, my, BOX_W, BOX_H);
    ctx.save();
    ctx.translate(mx + Math.sin(this.t * 1.7) * 6, my);
    drawFace(ctx, POSES.stand, this.t, 'idle');
    ctx.restore();
    ctx.restore();
    rrPath(ctx, P.x, P.y, P.w, P.h, 40);
    ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.stroke();
    // 말풍선
    const wob = Math.sin(this.t * 3) * 4;
    box(ctx, 690, 640 + wob, 300, 84, 30, C.white, OUTLINE, 6);
    text(ctx, '반만 숨었음', 840, 684 + wob, { size: 34, weight: 900 });

    text(ctx, '몸에 색을 칠해서 배경에 숨어라!', 540, 1360, { size: 42, weight: 800 });
    this.buttons.draw(ctx);
    const best = getSave().best[STAGES[0].id];
    text(ctx, best !== undefined ? `편의점 1 최고 점수 ${best}점` : '배경과 똑같이 칠할수록 고득점', 540, 1650, { size: 32, weight: 800, color: C.mute });
    text(ctx, '개발 중 미리보기 · 편의점 1스테이지', 540, 1860, { size: 26, weight: 700, color: '#b3a9c9' });
    this.iris.draw(ctx);
  }

  /** "숨바꼭" + 붓자국 위의 "칠" + 물감 방울 */
  private drawLogo(ctx: Ctx) {
    const y = 360;
    ctx.save();
    ctx.translate(540, y);
    ctx.rotate(-0.04 + Math.sin(this.t * 1.5) * 0.01);
    // 붓 자국
    ctx.save();
    ctx.translate(250, 6);
    ctx.rotate(-0.12);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.ellipse(4, 12, 150, 92, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.strawberry;
    ctx.beginPath(); ctx.ellipse(0, 0, 150, 92, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.stroke();
    // 흘러내리는 물감
    for (const [dx, len] of [[-60, 90], [10, 130], [80, 70]] as const) {
      const l = len + Math.sin(this.t * 2 + dx) * 8;
      ctx.beginPath();
      ctx.moveTo(dx - 16, 60);
      ctx.lineTo(dx - 16, 60 + l);
      ctx.arc(dx, 60 + l, 16, Math.PI, 0, true);
      ctx.lineTo(dx + 16, 60);
      ctx.fillStyle = C.strawberry; ctx.fill();
      ctx.lineWidth = 6; ctx.stroke();
    }
    ctx.fillStyle = C.strawberry;
    ctx.beginPath(); ctx.ellipse(0, 20, 130, 60, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(ctx, '숨바꼭', -90, 0, { size: 180, weight: 900, color: C.white, stroke: OUTLINE, strokeW: 24, drop: 14 });
    text(ctx, '칠', 250, -6, { size: 200, weight: 900, color: C.lemon, stroke: OUTLINE, strokeW: 24, drop: 14 });
    ctx.restore();
  }

  pointerDown(p: Pt, id: number) { if (!this.iris.active) this.buttons.down(p, id); }
  pointerMove(p: Pt, _pts: Pt[], id: number) { this.buttons.move(p, id); }
  pointerUp(p: Pt, id: number) { this.buttons.up(p, id); }
}
