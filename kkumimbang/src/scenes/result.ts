// 결과 화면: 손님 반응 → 별점 팡팡 → 조건 체크 → 코인 획득 (+ 광고 보고 2배)
import { app, W, H, type Pointer, type Scene } from '../core/app';
import { clamp, easeOutBack, rand, Spring } from '../core/math';
import { Particles } from '../core/particles';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { renderDesign, type Design } from '../game/design';
import type { Judgement, Order } from '../game/judge';
import { game } from '../game/state';
import { showRewardedAd } from '../monetization/ads';
import { ButtonSet } from '../ui/button';
import { drawCustomer, reaction, type Mood } from '../ui/customers';
import { C, card, coinIcon, rr, softStar, text, wrapText } from '../ui/draw';

export interface ResultParams {
  design: Design;
  judgement: Judgement;
  order: Order | null;
  customer: string;
}

const STAR_START = 0.9;
const STAR_GAP = 0.32;

export class ResultScene implements Scene {
  private p!: ResultParams;
  private t = 0;
  private time = 0;
  private starsShown = 0;
  private starSprings: Spring[] = [];
  private coinShown = 0;
  private coinTotal = 0;
  private coinTickAt = 0;
  private doubled = false;
  private adBusy = false;
  private line = '';
  private fx = new Particles();
  private buttons = new ButtonSet();
  private designIn = new Spring(0, 1, 160, 14);

  constructor() {
    this.buttons.add({
      x: 40, y: 724, w: W - 80, h: 50, label: '광고 보고 코인 2배', size: 16, color: C.lemon, textColor: C.ink,
      sub: undefined,
      visible: () => this.countDone && !this.doubled,
      enabled: () => !this.adBusy,
      pulse: true,
      onTap: () => this.watchAd(),
    });
    this.buttons.add({
      x: 40, y: 784, w: W - 80, h: 46, label: '가게로 돌아가기', size: 16, color: C.pinkDeep,
      visible: () => this.countDone,
      onTap: () => app.go('shop', { fromDelivery: true }),
    });
  }

  private get countDone() {
    return this.t > this.coinStart + 1.0;
  }
  private get coinStart() {
    return STAR_START + STAR_GAP * this.p.judgement.stars + 0.5;
  }

  enter(params?: unknown) {
    this.p = params as ResultParams;
    const j = this.p.judgement;
    this.t = 0;
    this.starsShown = 0;
    this.starSprings = [0, 1, 2, 3, 4].map(() => new Spring(0, 0, 420, 12));
    this.coinShown = 0;
    this.coinTotal = j.coins;
    this.doubled = false;
    this.adBusy = false;
    this.line = reaction(j.stars);
    this.designIn = new Spring(0, 1, 160, 14);
    this.fx.clear();
    // 기록·코인 지급은 들어오자마자 (중간에 앱을 꺼도 보상 유지)
    game.recordDelivery(this.p.design, j.stars);
    game.addCoins(j.coins);
    if (j.stars >= 3) sfx.play('jingle');
    else sfx.play('meh');
    haptics.success();
  }

  private async watchAd() {
    this.adBusy = true;
    const ok = await showRewardedAd('result_double');
    this.adBusy = false;
    if (!ok) return;
    game.addCoins(this.p.judgement.coins);
    this.coinTotal = this.p.judgement.coins * 2;
    this.doubled = true;
    sfx.play('unlock');
    haptics.success();
    this.fx.burst('star', W / 2, 690, 12, 220, ['#ffd96b', '#ffb3cf', '#ffffff'], 7, 0.8, 300);
  }

  update(dt: number) {
    this.t += dt;
    this.time += dt;
    this.designIn.update(dt);
    const j = this.p.judgement;
    // 별 하나씩 팡!
    const want = clamp(Math.floor((this.t - STAR_START) / STAR_GAP) + 1, 0, j.stars);
    while (this.starsShown < want) {
      const i = this.starsShown++;
      this.starSprings[i].target = 1;
      this.starSprings[i].kick(0, 9);
      sfx.play('star', i, 0.01);
      haptics.light();
      const [sx, sy] = this.starPos(i);
      this.fx.burst('spark', sx, sy, 6, 160, ['#ffe58a', '#ffffff', '#ffc2d6'], 5, 0.5);
      if (i === 4) this.fx.burst('heart', W / 2, 480, 14, 260, ['#ff8fb8', '#ffc2d6', '#ffd96b'], 9, 1.0, 200);
    }
    this.starSprings.forEach((s) => s.update(dt));
    // 코인 카운트업
    if (this.t > this.coinStart) {
      const target = this.coinTotal;
      const prev = Math.floor(this.coinShown);
      this.coinShown = Math.min(target, this.coinShown + Math.max(target, 30) * dt * 1.4);
      if (Math.floor(this.coinShown) !== prev && this.time - this.coinTickAt > 0.06) {
        this.coinTickAt = this.time;
        sfx.play('coin', 0, 0.03);
      }
    }
    // 별 4개 이상이면 꽃가루
    if (j.stars >= 4 && this.t > STAR_START && this.t < 4 && Math.random() < dt * 14) {
      this.fx.emit(Math.random() < 0.5 ? 'heart' : 'star', rand(20, W - 20), -10, {
        vx: rand(-30, 30), vy: rand(60, 140), g: 40, drag: 0.5, size: rand(5, 8), max: 3,
        color: ['#ff8fb8', '#ffd96b', '#8fe0c4', '#c6a8ff'][Math.floor(rand(0, 4))],
      });
    }
    this.fx.update(dt);
    this.buttons.update(dt);
  }

  private starPos(i: number): [number, number] {
    return [W / 2 + (i - 2) * 56, 486];
  }

  render(ctx: CanvasRenderingContext2D) {
    const j = this.p.judgement;
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#fff3f8');
    gr.addColorStop(1, '#ffe2ee');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    // 햇살 무늬
    ctx.save();
    ctx.translate(W / 2, 300);
    ctx.rotate(this.time * 0.15);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-40, -420);
      ctx.lineTo(40, -420);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 손님 + 말풍선
    const mood: Mood = this.t < STAR_START ? 'normal' : j.stars >= 5 ? 'love' : j.stars >= 3 ? 'happy' : j.stars === 2 ? 'normal' : 'meh';
    drawCustomer(ctx, this.p.customer, 72, 96, 0.82, this.time, mood);
    card(ctx, 138, 44, W - 156, 92, 22, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(142, 92); ctx.lineTo(126, 104); ctx.lineTo(146, 106); ctx.closePath(); ctx.fill();
    wrapText(ctx, this.t < STAR_START ? '두근두근…' : this.line, 154, 60, W - 186, 20, 15, C.ink, 'left', 800);

    // 완성작
    const s = this.designIn.x;
    ctx.save();
    ctx.translate(W / 2, 300);
    ctx.rotate(-0.06 * s);
    ctx.scale(0.55 + 0.05 * s, 0.55 + 0.05 * s);
    ctx.globalAlpha = clamp(s, 0, 1);
    renderDesign(ctx, this.p.design, 0, 0, 1, app.pixelRatio * 0.6);
    ctx.restore();
    ctx.globalAlpha = 1;

    // 별점
    for (let i = 0; i < 5; i++) {
      const [x, y] = this.starPos(i);
      softStar(ctx, x, y + 2, 22, 'rgba(160,110,140,0.18)');
      softStar(ctx, x, y, 22, '#f3e3ea');
      if (i < this.starsShown) {
        const k = Math.max(0, this.starSprings[i].x);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(k, k);
        ctx.rotate((1 - Math.min(1, k)) * 0.8);
        softStar(ctx, 0, 0, 24, '#ffd34d', '#f2a91f');
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.ellipse(-7, -8, 5, 3, -0.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 조건 체크
    const lt = this.t - (STAR_START + STAR_GAP * j.stars);
    if (lt > 0) {
      ctx.globalAlpha = clamp(lt * 3, 0, 1);
      const rows = [...j.checks.map((c) => ({ ...c, bonus: false })), ...j.bonuses.map((b) => ({ ...b, bonus: true }))];
      const top = 526;
      card(ctx, 30, top, W - 60, 22 + rows.length * 23, 18, 'rgba(255,255,255,0.9)', 'rgba(160,110,140,0.12)', 3);
      rows.forEach((r, i) => {
        const y = top + 22 + i * 23;
        ctx.fillStyle = r.ok ? C.mintDeep : '#e8d6df';
        ctx.beginPath(); ctx.arc(52, y, 8.5, 0, Math.PI * 2); ctx.fill();
        text(ctx, r.ok ? '✓' : '·', 52, y + 1, 12, '#fff');
        text(ctx, (r.bonus ? '보너스 · ' : '') + r.label, 68, y + 1, 13.5, r.ok ? C.ink : C.inkSoft, 'left', r.ok ? 800 : 600);
        if (r.progress) text(ctx, r.progress, W - 46, y + 1, 12, C.inkSoft, 'right', 700);
      });
      ctx.globalAlpha = 1;
    }

    // 코인
    if (this.t > this.coinStart - 0.2) {
      const k = easeOutBack(clamp((this.t - this.coinStart + 0.2) * 3, 0, 1));
      ctx.save();
      ctx.translate(W / 2, 692);
      ctx.scale(k, k);
      card(ctx, -86, -20, 172, 40, 20, '#fff7dc', 'rgba(200,150,40,0.25)', 3);
      coinIcon(ctx, -54, 0, 12);
      text(ctx, '+' + Math.floor(this.coinShown), 8, 1, 22, '#c98a0c');
      if (this.doubled) {
        rr(ctx, 50, -30, 44, 20, 10);
        ctx.fillStyle = C.pinkDeep;
        ctx.fill();
        text(ctx, 'x2', 72, -19, 12, '#fff');
      }
      ctx.restore();
    }

    this.buttons.render(ctx, this.time);
    this.fx.render(ctx);
  }

  pointerDown(p: Pointer) {
    // 연출 중 탭하면 빨리감기
    if (!this.buttons.down(p) && !this.countDone) {
      this.t = Math.max(this.t, this.coinStart + 1.0);
      this.starsShown = Math.max(this.starsShown, 0);
    }
  }
  pointerUp(p: Pointer) {
    this.buttons.up(p);
  }
}
