// 타이틀 화면
import { app, W, H, type Pointer, type Scene } from '../core/app';
import { Spring } from '../core/math';
import { drawShadow, drawSprite, sprite } from '../assets/assets';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { renderDesign, type Design } from '../game/design';
import { C, outlineText, text } from '../ui/draw';

const DEMO: Design = {
  caseId: 'dots',
  coated: true,
  stickers: [
    { id: 'heart', x: 40, y: -80, rot: 0.2, scale: 1.1, pressed: true },
    { id: 'bear', x: -30, y: 10, rot: -0.15, scale: 1.25, pressed: true },
    { id: 'star', x: 50, y: 60, rot: 0.3, scale: 0.9, pressed: true },
    { id: 'cloud', x: -40, y: 130, rot: -0.1, scale: 1, pressed: true },
    { id: 'flower', x: 50, y: 160, rot: 0.1, scale: 0.85, pressed: true },
  ],
};

const FLOAT = ['heart', 'star', 'cat', 'flower', 'cloud', 'bear'];

export class TitleScene implements Scene {
  private time = 0;
  private logo = new Spring(0, 1, 220, 11);
  private leaving = false;

  enter() {
    this.logo.kick(0.3, 0);
    this.leaving = false;
  }

  update(dt: number) {
    this.time += dt;
    this.logo.update(dt);
  }

  render(ctx: CanvasRenderingContext2D) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ffe3ef');
    g.addColorStop(0.6, '#fff1e6');
    g.addColorStop(1, '#e9f6ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 배경 땡땡이
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let y = 0; y < H; y += 34)
      for (let x = (y / 34) % 2 ? 17 : 0; x < W; x += 34) {
        ctx.beginPath(); ctx.arc(x, y + ((this.time * 8) % 34), 3, 0, Math.PI * 2); ctx.fill();
      }

    // 데모 케이스
    ctx.save();
    ctx.translate(W / 2, 470 + Math.sin(this.time * 1.6) * 6);
    ctx.rotate(Math.sin(this.time * 0.9) * 0.04);
    renderDesign(ctx, DEMO, 0, 0, 0.8, app.pixelRatio);
    ctx.restore();

    // 주변을 떠다니는 스티커
    FLOAT.forEach((id, i) => {
      const a = (i / FLOAT.length) * Math.PI * 2 + this.time * 0.25;
      const x = W / 2 + Math.cos(a) * 150, y = 470 + Math.sin(a) * 230;
      const rot = Math.sin(this.time * 2 + i) * 0.25;
      drawShadow(ctx, id, x, y, 56, rot, 0.8);
      drawSprite(ctx, sprite(id).art, x, y - 2, 56, rot);
    });

    // 로고
    const s = this.logo.x;
    ctx.save();
    ctx.translate(W / 2, 150);
    ctx.scale(s, s);
    ctx.rotate(Math.sin(this.time * 1.3) * 0.03);
    outlineText(ctx, '꾸밈방', 0, 0, 72, C.pinkDeep, '#ffffff', 14);
    ctx.restore();
    text(ctx, '폰꾸 ASMR 가게', W / 2, 212, 18, C.ink, 'center', 900);

    const a = 0.55 + 0.45 * Math.sin(this.time * 3.5);
    ctx.globalAlpha = a;
    text(ctx, '화면을 터치해서 가게 열기', W / 2, H - 70, 16, C.inkSoft);
    ctx.globalAlpha = 1;
  }

  pointerUp(_p: Pointer) {
    if (this.leaving) return;
    this.leaving = true;
    sfx.play('press', 0.5);
    haptics.medium();
    app.go('shop');
  }
}
