// 가게 화면: 손님이 와서 주문 → 주문 받기 / 상점 / 앨범 / 설정
import { app, W, H, type Pointer, type Scene } from '../core/app';
import { clamp, Spring } from '../core/math';
import { Particles } from '../core/particles';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { game } from '../game/state';
import { renderDesign } from '../game/design';
import { resetGame } from '../save/storage';
import { shouldShowInterstitial, showInterstitial } from '../monetization/ads';
import { restorePurchases } from '../monetization/iap';
import { ButtonSet } from '../ui/button';
import { drawCustomer, customerDef } from '../ui/customers';
import { C, card, heartPath, outlineText, rr, text, wrapText } from '../ui/draw';
import { coinPill, gearIcon } from '../ui/hud';
import { drawFloor, drawProp, drawWall } from '../ui/interiorArt';

const FLOOR_Y = 560;
const COUNTER_Y = 446;

export class ShopScene implements Scene {
  private time = 0;
  private buttons = new ButtonSet();
  private settings = new ButtonSet();
  private showSettings = false;
  private resetArmed = false;
  private arrive = new Spring(1, 0, 180, 13);
  private bubble = new Spring(0, 1, 300, 14);
  private fx = new Particles();
  private adOverlay = 0;
  private coinBump = 0;
  private toast: { msg: string; t: number } | null = null;

  constructor() {
    this.buttons.add({
      x: 40, y: 640, w: W - 80, h: 62, label: '주문 받기', sub: '꾸미러 가요!', size: 20, color: C.pinkDeep,
      pulse: true, enabled: () => this.adOverlay <= 0,
      onTap: () => this.startOrder(),
    });
    this.buttons.add({
      x: 40, y: 718, w: (W - 92) / 2, h: 54, label: '상점', size: 17, color: C.mintDeep,
      icon: (ctx, x, y) => bagIcon(ctx, x, y),
      onTap: () => app.go('store'),
    });
    this.buttons.add({
      x: 52 + (W - 92) / 2, y: 718, w: (W - 92) / 2, h: 54, label: '앨범', size: 17, color: C.lilac,
      icon: (ctx, x, y) => albumIcon(ctx, x, y),
      onTap: () => app.go('album'),
    });
    this.buttons.add({
      x: W - 54, y: 14, w: 40, h: 36, label: '', color: '#ffffff', radius: 18,
      icon: (ctx, x, y) => gearIcon(ctx, x, y),
      onTap: () => { this.showSettings = true; this.resetArmed = false; },
    });

    // 설정 패널 버튼
    const px = 50, pw = W - 100;
    this.settings.add({
      x: px + 20, y: 300, w: pw - 40, h: 48, label: '', size: 16, color: '#fff4f8', textColor: C.ink,
      onTap: () => {
        game.data.settings.sound = !game.data.settings.sound;
        game.applySettings();
        game.save();
      },
    }).o.label = '';
    this.settings.add({
      x: px + 20, y: 358, w: pw - 40, h: 48, label: '', size: 16, color: '#fff4f8', textColor: C.ink,
      onTap: () => {
        game.data.settings.haptics = !game.data.settings.haptics;
        game.applySettings();
        game.save();
        haptics.medium();
      },
    });
    this.settings.add({
      x: px + 20, y: 416, w: pw - 40, h: 44, label: '구매 복원', size: 15, color: '#ffffff', textColor: C.ink,
      onTap: async () => {
        const ids = await restorePurchases();
        this.showToast(ids.length ? '구매 내역을 복원했어요' : '복원할 구매 내역이 없어요');
      },
    });
    this.settings.add({
      x: px + 20, y: 470, w: pw - 40, h: 44, label: '데이터 초기화', size: 15, color: '#ffffff', textColor: '#e0557f',
      onTap: () => {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.showToast('한 번 더 누르면 모든 진행이 지워져요');
          return;
        }
        resetGame();
        game.load();
        game.order = null;
        this.showSettings = false;
        this.newCustomer();
        this.showToast('처음부터 다시 시작해요');
      },
    });
    this.settings.add({
      x: px + 20, y: 532, w: pw - 40, h: 48, label: '닫기', size: 16, color: C.pink,
      onTap: () => { this.showSettings = false; },
    });
  }

  enter(params?: unknown) {
    const p = (params ?? {}) as { fromDelivery?: boolean };
    this.showSettings = false;
    this.fx.clear();
    if (p.fromDelivery && shouldShowInterstitial(game.data.deliveries)) {
      // 3번 납품마다 전면광고 자리
      this.adOverlay = 1;
      showInterstitial('after_delivery').then(() => {
        this.adOverlay = 0;
        this.newCustomer();
      });
      return;
    }
    if (!game.order) this.newCustomer();
    else {
      this.arrive.kick(0, 0);
      this.bubble.kick(1, 0);
    }
  }

  private newCustomer() {
    game.nextOrder();
    this.arrive.kick(1, 0);
    this.arrive.target = 0;
    this.bubble.kick(0, 0);
    this.bubble.target = 0;
    setTimeout(() => {
      this.bubble.target = 1;
      sfx.play('bubble');
    }, 650);
    setTimeout(() => sfx.play('unlock', 0, 0.02), 120); // 딸랑~ 손님 입장
  }

  private startOrder() {
    if (!game.order) return;
    app.go('decorate', {
      order: game.order,
      customer: game.customer,
      ownedSheets: game.data.ownedSheets,
      ownedCases: game.data.ownedCases,
      caseId: game.data.lastCase,
    });
  }

  showToast(msg: string) {
    this.toast = { msg, t: 2.2 };
  }

  update(dt: number) {
    this.time += dt;
    this.arrive.update(dt);
    this.bubble.update(dt);
    this.buttons.update(dt);
    this.settings.update(dt);
    this.fx.update(dt);
    this.coinBump = Math.max(0, this.coinBump - dt * 3);
    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
    // 가게 분위기 반짝이
    if (Math.random() < dt * 1.5) {
      this.fx.emit('spark', 20 + Math.random() * (W - 40), 140 + Math.random() * 280, { vy: -8, size: 3, max: 1.2, color: 'rgba(255,255,255,0.9)', drag: 0 });
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    const eq = game.data.equipped;
    drawWall(ctx, eq.wallpaper, 0, 0, W, FLOOR_Y);
    drawFloor(ctx, eq.floor, 0, FLOOR_Y, W, H - FLOOR_Y);
    const night = eq.wallpaper === 'wall_night';

    // 간판
    card(ctx, W / 2 - 92, 62, 184, 54, 22, '#ffffff', 'rgba(160,110,140,0.22)', 5);
    ctx.fillStyle = '#ff8fb8';
    heartPath(ctx, W / 2 - 70, 89, 18); ctx.fill();
    heartPath(ctx, W / 2 + 70, 89, 18); ctx.fill();
    outlineText(ctx, '꾸밈방', W / 2, 90, 28, C.pinkDeep, '#ffffff', 5);
    text(ctx, '폰꾸 ASMR 가게', W / 2, 128, 12, night ? '#fff' : C.inkSoft, 'center', 800);

    // 벽 선반: 최근 완성작 3개
    const album = game.data.album.slice(-3);
    rr(ctx, 236, 232, 138, 10, 5);
    ctx.fillStyle = '#e9b98f';
    ctx.fill();
    album.forEach((d, i) => {
      ctx.save();
      ctx.translate(262 + i * 43, 196);
      ctx.rotate((i - 1) * 0.06);
      renderDesign(ctx, d, 0, 0, 0.16, app.pixelRatio);
      ctx.restore();
    });
    if (!album.length) text(ctx, '완성작이 여기 진열돼요', 305, 216, 10.5, night ? '#fff' : C.inkSoft, 'center', 700);

    if (eq.props.includes('prop_neon')) drawProp(ctx, 'prop_neon', 70, 250, 0.9, this.time);
    if (eq.props.includes('prop_plant')) drawProp(ctx, 'prop_plant', 355, 628, 0.9, this.time);

    // 손님 (오른쪽에서 걸어 들어옴)
    const ax = this.arrive.x * 260;
    const hop = Math.abs(Math.sin(this.arrive.x * 12)) * 10 * clamp(this.arrive.x * 3, 0, 1);
    if (game.order && this.adOverlay <= 0) drawCustomer(ctx, game.customer, 120 + ax, 360 - hop, 1.05, this.time, 'normal');

    // 카운터
    ctx.fillStyle = 'rgba(120,60,90,0.18)';
    rr(ctx, -10, COUNTER_Y + 8, W + 20, 120, 18);
    ctx.fill();
    ctx.fillStyle = '#ffd3e2';
    rr(ctx, -10, COUNTER_Y + 18, W + 20, 100, 14);
    ctx.fill();
    ctx.fillStyle = '#fff4f8';
    rr(ctx, -10, COUNTER_Y, W + 20, 26, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let x = 18; x < W; x += 46) {
      heartPath(ctx, x, COUNTER_Y + 70, 16);
      ctx.fill();
    }
    if (eq.props.includes('prop_doll')) drawProp(ctx, 'prop_doll', 46, COUNTER_Y + 10, 0.9, this.time);
    if (eq.props.includes('prop_lamp')) drawProp(ctx, 'prop_lamp', 345, COUNTER_Y + 10, 0.85, this.time);

    // 주문 말풍선
    const b = this.bubble.x;
    if (game.order && b > 0.01 && this.adOverlay <= 0) {
      ctx.save();
      ctx.translate(278, 330);
      ctx.scale(b, b);
      ctx.translate(-278, -330);
      card(ctx, 176, 262, 200, 134, 22, '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(182, 350); ctx.lineTo(164, 366); ctx.lineTo(190, 364); ctx.closePath(); ctx.fill();
      text(ctx, customerDef(game.customer).name, 192, 282, 12, C.pinkDeep, 'left', 900);
      wrapText(ctx, game.order.text, 192, 296, 170, 19, 14, C.ink, 'left', 800);
      ctx.restore();
    }

    // HUD
    coinPill(ctx, 14, 14, game.coins, this.coinBump);
    const stars = game.data.totalStars;
    card(ctx, 14, 56, 84, 26, 13, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0)', 0);
    text(ctx, `★${stars} · 납품 ${game.data.deliveries}`, 56, 70, 11, C.inkSoft, 'center', 800);

    this.buttons.render(ctx, this.time);
    this.fx.render(ctx);

    if (this.adOverlay > 0) {
      ctx.fillStyle = 'rgba(40,30,50,0.75)';
      ctx.fillRect(0, 0, W, H);
      text(ctx, '광고 자리 (테스트)', W / 2, H / 2 - 10, 18, '#fff');
      text(ctx, '실제 광고 SDK 연동 전 가짜 전면광고', W / 2, H / 2 + 18, 12, '#ddd', 'center', 600);
    }
    if (this.showSettings) this.drawSettings(ctx);
    if (this.toast) {
      ctx.globalAlpha = Math.min(1, this.toast.t * 3);
      card(ctx, W / 2 - 140, 600, 280, 34, 17, 'rgba(91,69,96,0.9)', 'rgba(0,0,0,0)', 0);
      text(ctx, this.toast.msg, W / 2, 617, 13, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  private drawSettings(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(60,40,60,0.45)';
    ctx.fillRect(0, 0, W, H);
    card(ctx, 50, 220, W - 100, 380, 28, '#ffffff');
    text(ctx, '설정', W / 2, 262, 20);
    const s = game.data.settings;
    this.settings.list[0].o.label = `효과음  ${s.sound ? '켜짐 ♪' : '꺼짐'}`;
    this.settings.list[1].o.label = `진동  ${s.haptics ? '켜짐' : '꺼짐'}`;
    this.settings.list[4].o.label = this.resetArmed ? '정말 초기화할까요?' : '데이터 초기화';
    this.settings.render(ctx, this.time);
  }

  pointerDown(p: Pointer) {
    if (this.adOverlay > 0) return;
    if (this.showSettings) {
      this.settings.down(p);
      return;
    }
    if (this.buttons.down(p)) return;
    // 손님 탭하면 반응
    if (game.order && Math.abs(p.x - 120) < 50 && Math.abs(p.y - 380) < 70) {
      sfx.play('bubble');
      haptics.light();
      this.fx.burst('heart', p.x, p.y - 40, 5, 90, ['#ff8fb8', '#ffc2d6'], 7, 0.7, -60);
    }
  }
  pointerUp(p: Pointer) {
    if (this.showSettings) this.settings.up(p);
    else this.buttons.up(p);
  }
}

function bagIcon(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = 2.5;
  rr(ctx, x - 9, y - 5, 18, 14, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 5, 5, Math.PI, 0);
  ctx.stroke();
}

function albumIcon(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#fff';
  rr(ctx, x - 9, y - 9, 18, 18, 4);
  ctx.fill();
  ctx.fillStyle = C.lilac;
  heartPath(ctx, x, y + 1, 11);
  ctx.fill();
}
