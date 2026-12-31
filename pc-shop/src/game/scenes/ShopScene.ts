// 가게 화면: 손님 입장(대화) → 조립 → 전원 → 가격 → 결과 → 다음 손님
import Phaser from 'phaser';
import {
  CATEGORIES, CATEGORY_LABEL, LAST_CALL, TESTABLE, decorDef, formatClock, formatWon, solveCheapest, unlockedFilter, unlocksBetween, needsCooler, needsDedicatedGpu,
  type Catalog, type Category, type Part, type ShopSession, type Visit,
} from '../../core';
import { COLOR, H, W, ZOOM, measureSafeArea, type SafeArea } from '../config';
import { customerImage, decorImage, partIcon } from '../assets';
import { Board } from '../views/Board';
import { Shelf } from '../views/Shelf';
import { Memo, StatsStrip } from '../views/Memo';
import { BootOverlay } from '../views/BootOverlay';
import { PriceSheet, showResult } from '../views/SaleViews';
import { showDialogueReplay, showPartPopup, toast } from '../views/Popups';
import { Button, bubble, dimmer, roundRect, text } from '../ui';
import { audio, haptic, sfx } from '../audio';
import { tutorial } from '../views/Coach';
import { showSettings } from '../views/SettingsPanel';

const SYMPTOM_TEXT: Record<string, string> = {
  no_power: '전원이 안 들어옴', no_display: '팬은 도는데 화면이 안 나옴', no_boot: '부팅 장치를 못 찾음', shutdown: '켜졌다가 꺼짐(과열?)',
};

const PAD = 12;

export class ShopScene extends Phaser.Scene {
  private cat!: Catalog;
  private session!: ShopSession;
  private visit!: Visit;
  private safe: SafeArea = { top: 0, bottom: 0 };
  private forcedArchetype?: string;

  private hud!: { money: Phaser.GameObjects.Text; rep: Phaser.GameObjects.Text; clock: Phaser.GameObjects.Text };
  private layer!: Phaser.GameObjects.Container; // 현재 모드 화면 (대화 or 조립)
  private board?: Board;
  private shelf?: Shelf;
  private stats?: StatsStrip;
  private powerBtn?: Button;
  private drag?: { part: Part; from: 'shelf' | 'board'; ghost: Phaser.GameObjects.Container };
  /** 화면이 바뀌면 증가. 이전 화면의 지연 콜백이 새 화면을 건드리지 않게 함 */
  private screenToken = 0;
  /** HUD에 표시 중인 값 (변화 연출용) */
  private shown = { money: 0, rep: 0 };
  private moneyTween?: Phaser.Tweens.Tween;

  constructor() { super('shop'); }

  create() {
    this.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
    this.cat = this.registry.get('catalog');
    this.session = this.registry.get('session');
    this.forcedArchetype = this.registry.get('forcedArchetype');
    this.safe = measureSafeArea(this.game.canvas);

    this.drawBackground();
    this.shown = { money: this.session.state.money, rep: this.session.state.reputation };
    this.drawHud();
    audio.playBgm('shop');
    this.layer = this.add.container(0, 0);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onDragMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onDragEnd(p));
    // 씬 재시작 시 이전 화면 정리
    this.events.once('shutdown', () => { this.clearLayer(); this.drag = undefined; });
    this.cameras.main.fadeIn(220, 243, 235, 221);

    // 개발용 훅 (Playwright 테스트·디버깅)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__shop = this;

    this.startVisit();
  }

  // ── 배경·HUD ───────────────────────────────────────────────

  private drawBackground() {
    const g = this.add.graphics();
    g.fillStyle(COLOR.wall, 1).fillRect(0, 0, W, H);
    // 벽 줄무늬
    g.fillStyle(0xe3d4bb, 1);
    for (let x = 0; x < W; x += 26) g.fillRect(x, 0, 13, 470);
    // 선반과 박스들
    const shelfY = [170, 270];
    for (const sy of shelfY) {
      g.fillStyle(0x9b7653, 1).fillRect(16, sy, W - 32, 8);
      for (let x = 24; x < W - 40; x += 38) {
        const h = 26 + ((x * 7) % 18);
        const colors = [0x6aa5e8, 0xf28b6e, 0x8ccf8a, 0xf2c94c, 0xb39ddb, 0xffffff];
        g.fillStyle(colors[(x / 38 + sy) % colors.length | 0], 1).fillRoundedRect(x, sy - h, 32, h, 3);
        g.fillStyle(0x000000, 0.08).fillRect(x, sy - h, 32, 5);
      }
    }
    // 바닥
    g.fillStyle(COLOR.floor, 1).fillRect(0, 470, W, H - 470);
    g.lineStyle(1, 0xbfa684, 1);
    for (let y = 500; y < H; y += 34) g.lineBetween(0, y, W, y);
    // 간판 (가게 규모에 따라 색·부제가 바뀜)
    const lv = this.session.state.shopLevel;
    const signY = this.safe.top + 54;
    const signColor = [0x2b2a28, 0x34306b, 0x0f5a4a, 0x7a1f2a][lv - 1] ?? 0x2b2a28;
    roundRect(g, W / 2 - 100, signY, 200, 46, 10, signColor, lv >= 4 ? 0xffd34d : undefined, 2);
    this.add.existing(g);
    text(this, W / 2, signY + 17, '용산 조립왕', { size: 19, bold: true, color: 0xffd34d }).setOrigin(0.5);
    text(this, W / 2, signY + 36, this.session.level.name, { size: 10, color: 0xe8dcc0 }).setOrigin(0.5);
    this.drawDecor(['wall', 'shelf', 'floor']);
  }

  /** 놓아둔 꾸미기 아이템을 정해진 자리에 그림 (계산대 위 아이템은 대화 화면에서) */
  private drawDecor(spots: string[], into?: Phaser.GameObjects.Container) {
    const SPOTS: Record<string, { x: number; y: number; size: number }[]> = {
      wall: [{ x: 58, y: 420, size: 50 }, { x: 332, y: 420, size: 50 }, { x: 195, y: 430, size: 44 }],
      shelf: [{ x: 44, y: 268, size: 38 }, { x: 346, y: 268, size: 38 }, { x: 44, y: 168, size: 36 }],
      floor: [{ x: 34, y: 500, size: 62 }, { x: 356, y: 500, size: 62 }, { x: 110, y: 492, size: 48 }],
      counter: [{ x: 128, y: 494, size: 40 }, { x: 352, y: 494, size: 42 }, { x: 170, y: 494, size: 34 }],
    };
    const used: Record<string, number> = {};
    for (const id of this.session.state.placedDecor) {
      const d = decorDef(id);
      if (!d || !spots.includes(d.spot)) continue;
      const i = used[d.spot] ?? 0;
      const pos = SPOTS[d.spot][i];
      used[d.spot] = i + 1;
      if (!pos) continue;
      const img = decorImage(this, pos.x, pos.y, id, pos.size);
      into?.add(img);
    }
  }

  private drawHud() {
    const y = this.safe.top + 8;
    // 결과 화면 위에도 보이게 (돈·평판이 오르는 연출)
    const g = this.add.graphics().setDepth(460);
    roundRect(g, PAD, y, W - PAD * 2, 34, 17, 0xffffff, COLOR.panelLine, 1, 0.95);
    this.hud = {
      money: text(this, PAD + 14, y + 8, '', { size: 14, bold: true }).setDepth(461),
      rep: text(this, W / 2 + 4, y + 8, '', { size: 14, bold: true }).setDepth(461).setOrigin(0.5, 0),
      clock: text(this, W - PAD - 14, y + 8, '', { size: 14, bold: true }).setDepth(461).setOrigin(1, 0),
    };
    // 시계를 누르면 일찍 마감
    const zone = this.add.zone(W - PAD - 120, y, 120, 34).setOrigin(0).setDepth(462).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.confirmEarlyClose());
    this.updateHud();
  }

  private updateHud() {
    const s = this.session.state;
    const dm = s.money - this.shown.money;
    const dr = s.reputation - this.shown.rep;
    if (dm !== 0) {
      // 돈이 바뀌면 숫자가 굴러가고, 변화량이 떠오름
      const from = this.shown.money;
      this.shown.money = s.money;
      this.moneyTween?.stop();
      const v = { n: from };
      this.moneyTween = this.tweens.add({
        targets: v, n: s.money, duration: Math.min(900, 300 + Math.abs(dm) / 5000), ease: 'Cubic.Out',
        onUpdate: () => this.hud.money.setText(`💰 ${formatWon(Math.round(v.n / 1000) * 1000)}`),
        onComplete: () => this.hud.money.setText(`💰 ${formatWon(s.money)}`),
      });
      this.floatDelta(this.hud.money.x + 40, `${dm > 0 ? '+' : '-'}${formatWon(Math.abs(dm))}`, dm > 0 ? COLOR.ok : COLOR.bad);
    } else this.hud.money.setText(`💰 ${formatWon(s.money)}`);
    if (dr !== 0) {
      this.shown.rep = s.reputation;
      this.floatDelta(this.hud.rep.x, `${dr > 0 ? '+' : ''}${dr}`, dr > 0 ? COLOR.gold : COLOR.bad);
      this.tweens.add({ targets: this.hud.rep, scale: { from: 1.25, to: 1 }, duration: 300, ease: 'Back.Out' });
    }
    this.hud.rep.setText(`⭐ 평판 ${s.reputation}`);
    const late = s.minute >= LAST_CALL;
    this.hud.clock.setText(`D${s.day} 🕒 ${formatClock(s.minute)}`).setColor(late ? '#d4483b' : '#2b2a28');
  }

  /** HUD 아래로 떠오르는 +/- 숫자 */
  private floatDelta(x: number, str: string, color: number) {
    const y = this.safe.top + 46;
    const t = text(this, x, y, str, { size: 13, bold: true, color }).setOrigin(0.5, 0);
    const bg = this.add.graphics();
    roundRect(bg, -t.width / 2 - 8, -3, t.width + 16, t.height + 6, 10, 0xffffff, undefined, 1, 0.92);
    const c = this.add.container(x, y, [bg, t.setPosition(0, 0)]).setDepth(470);
    this.tweens.add({ targets: c, y: y + 10, alpha: { from: 0, to: 1 }, duration: 200, ease: 'Back.Out' });
    this.tweens.add({ targets: c, alpha: 0, y: y + 2, delay: 1300, duration: 300, onComplete: () => c.destroy() });
  }

  private confirmEarlyClose() {
    if (this.drag || this.children.getByName('closeConfirm')) return;
    const root = this.add.container(0, 0).setDepth(600).setName('closeConfirm');
    const dim = dimmer(this, 0.5);
    dim.on('pointerup', () => root.destroy());
    const g = this.add.graphics();
    roundRect(g, 30, H / 2 - 110, W - 60, 220, 18, 0xffffff);
    const midVisit = this.visit.phase !== 'done';
    root.add([dim, g,
      text(this, W / 2, H / 2 - 86, '🌙 오늘 영업을 마칠까요?', { size: 18, bold: true }).setOrigin(0.5, 0),
      text(this, W / 2, H / 2 - 50, midVisit ? '지금 손님은 그냥 돌려보내요.\n(평판 변화 없음)' : '정산과 도매 주문으로 넘어가요.', { size: 13, color: COLOR.sub, align: 'center' }).setOrigin(0.5, 0),
      new Button(this, W / 2 - 66, H / 2 + 60, { w: 118, h: 48, label: '계속 영업', fill: 0xece6da, color: COLOR.ink, size: 14 }, () => root.destroy()),
      new Button(this, W / 2 + 66, H / 2 + 60, { w: 118, h: 48, label: '마감하기', fill: COLOR.ink, size: 14 }, () => { root.destroy(); this.endDay(); }),
      new Button(this, W / 2, H / 2 + 140, { w: 130, h: 40, label: '⚙️ 설정', fill: 0xffffff, color: COLOR.ink, size: 13 }, () => { root.destroy(); showSettings(this); }),
    ]);
  }

  /** 영업 종료 → 정산 화면 */
  private endDay() {
    if (this.session.state.phase !== 'open') return;
    this.clearLayer();
    const summary = this.session.closeDay();
    sfx('close');
    this.cameras.main.fadeOut(260, 29, 27, 24);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('office', { mode: 'settlement', summary }));
  }

  // ── 1. 손님 입장 + 대화 ──────────────────────────────────────

  private startVisit() {
    if (!this.session.canAcceptCustomer()) {
      this.showClosingTime();
      return;
    }
    this.visit = this.session.nextVisit(this.forcedArchetype);
    this.forcedArchetype = undefined;
    this.updateHud();
    this.showTalk();
  }

  /** 18:30이 지나면 더 이상 손님이 오지 않음 */
  private showClosingTime() {
    this.clearLayer();
    const g = this.add.graphics();
    g.fillStyle(0x1d1b18, 0.35).fillRect(0, 0, W, H);
    roundRect(g, 40, H / 2 - 90, W - 80, 180, 18, 0xffffff);
    this.layer.add([g,
      text(this, W / 2, H / 2 - 64, '🌆 영업 종료 시간', { size: 20, bold: true }).setOrigin(0.5, 0),
      text(this, W / 2, H / 2 - 28, '오늘은 손님이 더 오지 않아요.\n셔터 내리고 정산해 볼까요?', { size: 13, color: COLOR.sub, align: 'center' }).setOrigin(0.5, 0),
      new Button(this, W / 2, H / 2 + 52, { w: W - 120, h: 50, label: '마감 정산하기 →', size: 16 }, () => this.endDay()),
    ]);
  }

  private clearLayer() {
    this.screenToken++;
    this.tweens.killTweensOf(this.layer.list);
    this.shelf?.destroy();
    this.layer.removeAll(true);
    this.board = undefined;
    this.shelf = undefined;
    this.stats = undefined;
    this.powerBtn = undefined;
  }

  private showTalk() {
    this.clearLayer();
    const arch = this.visit.archetype;
    const lines = this.visit.request.lines;

    const cust = customerImage(this, W + 80, 520, arch.icon, 200);
    const counter = this.add.graphics();
    counter.fillStyle(COLOR.counter, 1).fillRect(0, 500, W, 70);
    counter.fillStyle(COLOR.counterTop, 1).fillRect(0, 492, W, 14);
    counter.fillStyle(0x000000, 0.12).fillRect(0, 506, W, 4);
    // 계산대 위 소품
    const deskPc = this.add.graphics();
    roundRect(deskPc, 22, 452, 58, 40, 5, 0x2a2a2e);
    deskPc.fillStyle(0x6fb3ff, 1).fillRect(27, 457, 48, 30);
    deskPc.fillStyle(0x2a2a2e, 1).fillRect(46, 492, 10, 4);
    const nameTag = text(this, W / 2 + 40, 588, arch.name, { size: 14, bold: true, color: 0xffffff }).setOrigin(0.5);
    const nameBg = this.add.graphics();
    roundRect(nameBg, nameTag.x - nameTag.width / 2 - 12, 576, nameTag.width + 24, 26, 13, 0x000000, undefined, 1, 0.35);
    this.layer.add([cust, counter, deskPc, nameBg, nameTag]);
    this.drawDecor(['counter'], this.layer);
    nameBg.setAlpha(0); nameTag.setAlpha(0);

    const hint = text(this, W / 2, H - this.safe.bottom - 40, '화면을 탭하면 다음 대사', { size: 13, color: 0x6e5b45 }).setOrigin(0.5);
    hint.setAlpha(0);
    this.layer.add(hint);

    const bubbles: Phaser.GameObjects.Container[] = [];
    let idx = 0;
    const token = this.screenToken;
    const tapZone = this.add.zone(0, 0, W, H).setOrigin(0).setInteractive();
    this.layer.add(tapZone);

    const showNext = () => {
      if (token !== this.screenToken || idx >= lines.length) return;
      const b = bubble(this, W / 2 + 10, 360, lines[idx], { maxW: 270, tail: 'right', size: 15 });
      if (idx > 0) sfx('pop');
      b.setPosition(W / 2 + 70 - 6, 352);
      this.layer.add(b);
      // 이전 말풍선은 위로 밀고 흐리게
      const shift = b.height + 10;
      for (const old of bubbles) this.tweens.add({ targets: old, y: old.y - shift, alpha: Math.max(0.35, old.alpha - 0.25), duration: 180 });
      bubbles.push(b);
      // 너무 위로 올라간 건 제거
      while (bubbles.length > 3) bubbles.shift()!.destroy();
      this.tweens.add({ targets: b, scale: { from: 0.7, to: 1 }, alpha: { from: 0, to: 1 }, duration: 180, ease: 'Back.Out' });
      idx++;
      if (idx >= lines.length) {
        tapZone.disableInteractive();
        hint.setVisible(false);
        this.time.delayedCall(250, () => { if (token === this.screenToken) this.showTalkActions(); });
      }
    };
    tapZone.on('pointerup', showNext);

    sfx('bell');
    const baseY = cust.y;
    this.tweens.add({ targets: cust, y: baseY - 10, yoyo: true, repeat: 2, duration: 85, ease: 'Sine.Out' });
    this.tweens.add({
      targets: cust, x: W / 2 + 40, duration: 500, ease: 'Cubic.Out',
      onComplete: () => {
        this.tweens.add({ targets: [nameBg, nameTag], alpha: 1, duration: 200 });
        this.tweens.add({ targets: hint, alpha: 1, duration: 300, delay: 600 });
        showNext();
      },
    });
    // 살짝 숨쉬는 모션
    this.tweens.add({ targets: cust, scaleY: cust.scaleY * 1.015, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.InOut', delay: 500 });
  }

  private showTalkActions() {
    const y = H - this.safe.bottom - 50;
    const memo = new Memo(this, this.cat, this.visit.request, PAD, 618, W - PAD * 2, () => this.replayDialogue());
    this.layer.add(memo.root);
    const sideW = 96;
    const decline = new Button(this, PAD + sideW / 2, y, { w: sideW, h: 54, label: '돌려보내기', fill: 0xe7e0d2, color: COLOR.ink, size: 13 }, () => this.declineVisit());
    const btn = new Button(this, PAD + sideW + 8 + (W - PAD * 2 - sideW - 8) / 2, y, { w: W - PAD * 2 - sideW - 8, h: 54, label: '견적 짜러 가기 🔧', size: 17 }, () => this.showAssembly());
    this.layer.add([decline, btn]);
    this.tweens.add({ targets: [btn, decline, memo.root], alpha: { from: 0, to: 1 }, duration: 200 });
    const hudY = this.safe.top + 8;
    tutorial(this, 'talk', [
      { rect: { x: PAD, y: 618, w: W - PAD * 2, h: memo.h }, title: '손님 메모', text: '손님 말이 여기에 정리돼요. 하고 싶은 게임·작업, 예산, 취향(화이트·RGB·작은 크기 등)을 확인하세요.\n"대화 다시 보기"로 다시 들을 수 있어요.' },
      { rect: { x: W - PAD - 126, y: hudY, w: 126, h: 34 }, title: '영업 시계', text: '손님을 받고, 조립하고, 테스트할 때마다 시간이 흘러요. 18:30 이후엔 손님이 오지 않아요.\n시계를 누르면 일찍 마감할 수도 있어요.' },
      { rect: { x: PAD + sideW + 8, y: y - 27, w: W - PAD * 2 - sideW - 8, h: 54 }, text: '준비됐으면 "견적 짜러 가기"!\n감당이 안 되는 손님은 돌려보내도 괜찮아요 (평판 변화 없음).' },
    ]);
  }

  /** 손님을 정중히 돌려보냄 → 다음 손님 */
  private declineVisit() {
    this.session.declineVisit(this.visit);
    this.visit.phase = 'done';
    sfx('sad');
    this.updateHud();
    toast(this, '“죄송해요, 지금은 어렵겠어요…” 손님이 돌아갔어요', H / 2);
    const token = ++this.screenToken;
    this.cameras.main.fadeOut(300, 243, 235, 221);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      if (token !== this.screenToken) return;
      this.startVisit();
      this.cameras.main.fadeIn(220, 243, 235, 221);
    });
  }

  private replayDialogue() {
    const a = this.visit.archetype;
    showDialogueReplay(this, a.icon, a.name, this.visit.request.lines);
  }

  // ── 2. 조립 ──────────────────────────────────────────────────

  private showAssembly() {
    this.clearLayer();
    const top = this.safe.top + 50;
    const bottom = H - this.safe.bottom - 8;
    const x = PAD, w = W - PAD * 2;

    const bg = this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    this.layer.add(bg);

    const memo = new Memo(this, this.cat, this.visit.request, x, top, w, () => this.replayDialogue());
    this.layer.add(memo.root);

    const actionsH = 52;
    const shelfH = 148;
    const statsH = 48;
    const shelfY = bottom - actionsH - 10 - shelfH;
    const statsY = shelfY - 8 - statsH;
    const boardY = top + memo.h + 8;
    const boardH = statsY - 8 - boardY;

    this.board = new Board(this, x, boardY, w, boardH);
    this.layer.add(this.board.root);
    this.stats = new StatsStrip(this, this.cat, x, statsY, w, statsH);
    this.layer.add(this.stats.root);
    this.shelf = new Shelf(this, x + 4, shelfY, w - 8, shelfH, {
      onTap: (p) => this.openPartPopup(p),
      onDragStart: (p, ptr) => this.startDrag(p, 'shelf', ptr),
      onTab: () => this.refreshShelf(),
    });
    this.layer.add(this.shelf.root);

    // 슬롯 탭/드래그 (조립대에서 빼기)
    const boardZone = this.add.zone(this.board.rect.x, this.board.rect.y, this.board.rect.width, this.board.rect.height).setOrigin(0).setInteractive();
    this.layer.add(boardZone);
    let press: { c: Category; x: number; y: number } | null = null;
    boardZone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const c = this.board!.slotAt(p.worldX, p.worldY);
      press = c ? { c, x: p.worldX, y: p.worldY } : null;
    });
    boardZone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!press || !p.isDown || this.drag) return;
      if (Phaser.Math.Distance.Between(press.x, press.y, p.worldX, p.worldY) > 10) {
        const part = this.visit.build[press.c];
        if (part && !this.visit.isLocked(press.c) && !this.visit.isRepair) this.startDrag(part, 'board', p);
        press = null;
      }
    });
    boardZone.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!press || this.drag) return;
      const c = this.board!.slotAt(p.worldX, p.worldY);
      if (c === press.c) {
        const part = this.visit.build[c];
        if (part) this.openPartPopup(part, true);
        else { this.shelf!.setCategory(c); this.refreshShelf(); }
      }
      press = null;
    });

    // 하단 버튼
    const ay = bottom - actionsH / 2;
    const quote = this.visit.request.quote;
    const sideW = 96;
    const repair = this.visit.isRepair;
    this.layer.add(new Button(this, x + sideW / 2, ay, { w: sideW, h: actionsH, label: repair ? '🔍 점검' : quote ? '견적서대로' : '비우기', fill: repair ? 0xffe2b8 : 0xe7e0d2, color: COLOR.ink, size: 14 }, () => {
      if (repair) { this.showInspect(); return; }
      if (quote) { this.visit.loadQuote(); toast(this, '견적서대로 담았어요. 맞는지 확인해 보세요!'); }
      else this.visit.clear();
      this.refreshAll();
    }));
    this.powerBtn = new Button(this, x + sideW + 8 + (w - sideW - 8) / 2, ay, { w: w - sideW - 8, h: actionsH, label: '⚡ 전원 ON', size: 17, fill: COLOR.ink }, () => this.powerOn());
    this.layer.add(this.powerBtn);

    this.shelf.setCategory(this.nextEmptyCategory() ?? 'cpu');
    this.refreshAll();
    const boardR = { x: this.board.rect.x, y: this.board.rect.y, w: this.board.rect.width, h: this.board.rect.height };
    const shelfR = { x: x + 4, y: shelfY, w: w - 8, h: shelfH };
    const powerR = { x: x + sideW + 8, y: ay - actionsH / 2, w: w - sideW - 8, h: actionsH };
    if (repair) {
      tutorial(this, 'repair', [
        { title: '🔧 수리 손님', text: '수리 손님은 "어디가 고장 났는지" 몰라요. 증상만 듣고 원인을 찾아야 해요.\n손님 PC는 이미 조립대에 올라와 있어요.' },
        { rect: { x, y: ay - actionsH / 2, w: sideW, h: actionsH }, text: '🔍 점검: 눈으로 살펴봐요 (5분). 단서가 보이기도 하지만, 상관없는 것도 섞여 있어요.' },
        { rect: boardR, text: '부품 칸을 탭하면 🧪 테스터로 검사하거나 🧹 청소할 수 있어요.\n메인보드·CPU는 테스터로 못 재니, 의심되면 교체해서 전원을 켜 보세요.' },
        { rect: shelfR, text: '고장 난 부품을 찾았으면 선반에서 같은 종류 부품을 끌어와 교체해요 (가게 재고 사용).\n멀쩡한 부품까지 갈면 수리비가 비싸지고, 오래 걸리면 별점이 깎여요!' },
      ], () => toast(this, '슬롯을 탭해서 테스트·청소, 선반에서 끌어오면 교체', 150));
    } else {
      tutorial(this, 'assembly', [
        { rect: shelfR, title: '부품 선반', text: '가게 재고가 있는 부품이에요. 카드를 위쪽 조립대로 끌어다 놓거나, 탭해서 사양을 보고 담아요.\n위의 탭으로 부품 종류를 바꿀 수 있어요.' },
        { rect: boardR, title: '조립대', text: 'CPU·메인보드·램·SSD·파워·케이스는 꼭 필요해요.\nCPU에 내장그래픽이 있으면 그래픽카드, 기본 쿨러가 있으면 쿨러는 생략할 수 있어요.\n담긴 부품을 탭하면 뺄 수 있어요.' },
        { rect: { x, y: statsY, w, h: statsH }, text: '전력 사용량과 지금까지의 적정가가 표시돼요. 파워 용량을 넘지 않게 주의!' },
        { rect: powerR, text: '다 담았으면 ⚡ 전원 ON! 소켓·램 규격·크기가 안 맞으면 부팅에 실패하고 시간만 흘러가요.' },
      ]);
    }
    this.layer.setAlpha(0);
    this.tweens.add({ targets: this.layer, alpha: 1, duration: 200 });
  }

  /** 아직 비어 있는 필요한 카테고리 */
  private nextEmptyCategory(after?: Category): Category | undefined {
    const b = this.visit.build;
    const needed = (c: Category) => {
      if (this.visit.isLocked(c)) return false;
      if (c === 'gpu') return needsDedicatedGpu(b) || !b.cpu;
      if (c === 'cooler') return needsCooler(b);
      return true;
    };
    const start = after ? CATEGORIES.indexOf(after) + 1 : 0;
    const order = [...CATEGORIES.slice(start), ...CATEGORIES.slice(0, start)];
    return order.find((c) => needed(c) && !b[c]);
  }

  private refreshAll(resetScroll = true) {
    if (!this.board) return;
    const b = this.visit.build;
    this.board.refresh(b, (c) => this.visit.isLocked(c), {
      gpu: b.cpu ? (b.cpu.igpu > 0 ? '선택 (내장그래픽 있음)' : '필수 (내장그래픽 없음)') : '조건부 필요',
      cooler: b.cpu ? (needsCooler(b) ? '필수 (기본 쿨러 없음)' : '선택 (기본 쿨러 있음)') : '조건부 필요',
    });
    this.stats!.update(this.visit);
    this.board.setBadges(this.visit.isRepair ? this.repairBadges() : {});
    this.refreshShelf(resetScroll);
  }

  private repairBadges() {
    const v = this.visit;
    const out: Partial<Record<Category, { text: string; color: number }>> = {};
    for (const c of CATEGORIES) {
      if (v.fresh.has(c)) { out[c] = { text: '🆕 교체', color: COLOR.accent }; continue; }
      const d = v.diag.get(c);
      if (d && d.partId === v.build[c]?.id) {
        out[c] = d.result === 'faulty' ? { text: '❌ 고장', color: COLOR.bad }
          : d.result === 'dirty' ? { text: '🧹 먼지', color: COLOR.warn }
            : { text: '✅ 정상', color: COLOR.ok };
      }
      if (v.cleaned.has(c) && !out[c]) out[c] = { text: '✨ 청소함', color: COLOR.ok };
    }
    return out;
  }

  // ── 수리 ─────────────────────────────────────────────────────

  private showInspect() {
    const v = this.visit;
    const { observations, minutes } = v.inspect();
    if (minutes) { this.session.spendTime(minutes); this.updateHud(); }
    const lines: string[] = [];
    lines.push('📋 증상: ' + v.request.repair!.symptoms.map((sy) => SYMPTOM_TEXT[sy]).join(' / '));
    lines.push('');
    lines.push('👀 육안 점검');
    for (const o of observations) lines.push('· ' + o);
    const tested = [...v.diag.entries()].filter(([c, d]) => d.partId === v.build[c]?.id);
    if (tested.length) {
      lines.push('');
      lines.push('🧪 테스터 결과');
      for (const [c, d] of tested) lines.push(`· ${CATEGORY_LABEL[c]}: ${d.result === 'faulty' ? '고장' : d.result === 'dirty' ? '먼지·과열' : '정상'}`);
    }
    lines.push('');
    lines.push('💡 메인보드·CPU는 테스터로 못 재요. 의심되면 교체해서 전원을 켜보세요');
    const root = this.add.container(0, 0).setDepth(500);
    const dim = dimmer(this, 0.5);
    dim.on('pointerup', () => root.destroy());
    const body = text(this, 44, 0, lines.join('\n'), { size: 13, lineSpacing: 5, wrap: W - 88 });
    const h = body.height + 110;
    const top = H / 2 - h / 2;
    body.setY(top + 52);
    const g = this.add.graphics();
    roundRect(g, 28, top, W - 56, h, 18, 0xffffff);
    root.add([dim, g, text(this, W / 2, top + 18, minutes ? `🔍 점검 노트 (+${minutes}분)` : '🔍 점검 노트', { size: 17, bold: true }).setOrigin(0.5, 0), body,
      new Button(this, W / 2, top + h - 32, { w: W - 100, h: 40, label: '닫기', fill: 0xece6da, color: COLOR.ink, size: 14 }, () => root.destroy())]);
  }

  private repairPopup(part: Part) {
    const v = this.visit;
    const c = part.category;
    const testable = TESTABLE.includes(c);
    const testMin = this.session.has('diag_kit') ? 5 : 10;
    const after = () => { this.updateHud(); this.refreshAll(false); };
    showPartPopup(this, part, 'remove', () => {}, {
      note: v.fresh.has(c) ? '가게 재고에서 새로 넣은 부품이에요' : '손님 PC에 있던 부품이에요',
      actions: [
        {
          label: testable ? `🧪 테스터로 검사 (${testMin}분)` : '🧪 테스터로 못 재요 (교체로 확인)',
          enabled: testable,
          onTap: () => {
            const r = v.test(c);
            this.session.spendTime(r.minutes);
            sfx('test');
            this.time.delayedCall(260, () => sfx(r.result === 'ok' ? 'coin' : 'error'));
            const msg = { faulty: '❌ 고장이에요!', dirty: '🧹 먼지가 껴서 과열돼요', ok: '✅ 정상이에요', untestable: '' }[r.result];
            toast(this, `${CATEGORY_LABEL[c]} 검사 결과: ${msg}`, 150, r.result === 'ok' ? COLOR.ok : r.result === 'faulty' ? COLOR.bad : COLOR.warn);
            after();
          },
        },
        ...(v.canClean(c) ? [{
          label: '🧹 청소·써멀 재도포 (15분)', fill: COLOR.warn,
          onTap: () => { this.session.spendTime(v.clean(c)); sfx('clean'); toast(this, `${CATEGORY_LABEL[c]} 깨끗하게 청소했어요`, 150, COLOR.ok); after(); },
        }] : []),
        ...(v.fresh.has(c) ? [{
          label: '↩ 손님 원래 부품으로 되돌리기', fill: 0xece6da, color: COLOR.ink,
          onTap: () => { v.restore(c); sfx('remove'); after(); },
        }] : []),
      ],
    });
  }

  private refreshShelf(resetScroll = true) {
    if (!this.shelf) return;
    const c = this.shelf.category;
    const b = this.visit.build;
    const filled = new Set(CATEGORIES.filter((k) => b[k]));
    // 수리: 가게가 새로 넣은 부품만 '장착' 표시 (손님 부품과 같은 모델이라도 재고는 따로)
    const inUse = new Set((this.visit.isRepair ? this.visit.newParts() : Object.values(b).filter(Boolean) as Part[]).map((p) => p.id));
    this.shelf.setParts(this.visit.shelf(c), filled, inUse, resetScroll, (p) => this.visit.stockOf(p));
  }

  private openPartPopup(part: Part, fromBoard = false) {
    const inBuild = this.visit.build[part.category]?.id === part.id;
    if (this.visit.isRepair && fromBoard && inBuild) { this.repairPopup(part); return; }
    const locked = this.visit.isLocked(part.category);
    const stock = this.visit.stockOf(part);
    const out = (!inBuild || this.visit.isRepair) && stock < 1;
    const mode = locked ? 'locked' : inBuild && !this.visit.isRepair ? 'remove' : out ? 'quick' : 'add';
    const quickPrice = this.session.quickOrderCost(part, 1);
    showPartPopup(this, part, mode, () => {
      if (mode === 'add') this.placePart(part);
      else if (mode === 'quick') {
        if (this.session.quickOrder(part, 1)) {
          sfx('quick');
          toast(this, `⚡ 퀵 기사님 도착! (${formatWon(quickPrice)}, ${this.session.has('quick_partner') ? 10 : 20}분)`, 140, COLOR.warn);
          this.updateHud();
          this.placePart(part);
        }
      } else if (mode === 'remove') { this.visit.remove(part.category); sfx('remove'); this.refreshAll(false); }
    }, { stock, quickPrice, canQuick: this.session.state.money >= quickPrice, addLabel: this.visit.isRepair ? '🔁 이 부품으로 교체 (재고 사용)' : undefined });
  }

  private placePart(part: Part) {
    const r = this.visit.place(part);
    if (!r.ok) {
      sfx('error');
      toast(this, r.reason === 'out_of_stock' ? '재고가 없어요. 카드를 탭하면 퀵 주문할 수 있어요' : '손님 PC에 있던 부품은 바꿀 수 없어요', 140, COLOR.bad);
      return false;
    }
    this.board!.pop(part.category);
    sfx('place');
    haptic('light');
    this.sparkle(this.board!.slotCenter(part.category));
    const next = this.nextEmptyCategory(part.category);
    if (next) this.shelf!.setCategory(next);
    this.refreshAll(!!next);
    return true;
  }

  /** 부품이 딱 들어갈 때 반짝 */
  private sparkle(at: { x: number; y: number }) {
    const p = this.add.particles(at.x, at.y, 'fx_spark', {
      speed: { min: 40, max: 120 }, lifespan: 380, scale: { start: 0.22, end: 0 }, tint: [0xffe066, 0xffffff, 0x9fd0ff],
      quantity: 10, emitting: false,
    }).setDepth(360);
    p.explode(10);
    this.time.delayedCall(500, () => p.destroy());
  }

  // ── 드래그 앤 드롭 ───────────────────────────────────────────

  private startDrag(part: Part, from: 'shelf' | 'board', p: Phaser.Input.Pointer) {
    if (this.drag) return;
    const shadow = this.add.graphics();
    roundRect(shadow, -32, -28, 64, 64, 14, 0x000000, undefined, 1, 0.15);
    const g = this.add.graphics();
    roundRect(g, -32, -32, 64, 64, 14, 0xffffff, COLOR.accent, 2.5);
    const icon = partIcon(this, 0, 0, part.icon, part.color, 48);
    const ghost = this.add.container(p.worldX, p.worldY - 30, [shadow, g, icon]).setDepth(350);
    sfx('pop');
    this.tweens.add({ targets: ghost, scale: { from: 0.7, to: 1.05 }, duration: 120 });
    this.drag = { part, from, ghost };
    if (from === 'board') { this.visit.remove(part.category); this.refreshAll(false); }
    this.onDragMove(p);
  }

  private onDragMove(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d) return;
    d.ghost.setPosition(p.worldX, p.worldY - 30);
    this.board?.highlight(this.board.contains(p.worldX, p.worldY - 30) ? d.part.category : null);
  }

  private onDragEnd(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d) return;
    this.drag = undefined;
    this.board?.highlight(null);
    const overBoard = this.board?.contains(p.worldX, p.worldY - 30);
    if (overBoard) {
      const target = this.board!.slotCenter(d.part.category);
      this.tweens.add({ targets: d.ghost, x: target.x, y: target.y, scale: 0.5, alpha: 0, duration: 140, onComplete: () => d.ghost.destroy() });
      if (!this.placePart(d.part) && d.from === 'board') this.refreshAll(false);
    } else {
      // 선반에서 왔으면 원위치, 조립대에서 왔으면 빠진 상태로 끝
      const back = d.from === 'shelf' ? this.shelf?.cardPosition(d.part.id) : null;
      this.tweens.add({
        targets: d.ghost, x: back?.x ?? d.ghost.x, y: back?.y ?? d.ghost.y + 40, alpha: 0, scale: 0.6, duration: 180,
        onComplete: () => d.ghost.destroy(),
      });
      if (d.from === 'board') { sfx('remove'); toast(this, `${d.part.name} 뺐어요`, 140); }
    }
  }

  // ── 3. 전원 ON ───────────────────────────────────────────────

  private powerOn() {
    const result = this.visit.powerOn();
    this.session.recordPowerOn(result.ok);
    this.updateHud();
    haptic('medium');
    if (!result.ok) {
      const cats = [...new Set(result.issues.filter((i) => i.severity === 'fatal').flatMap((i) => i.categories))];
      if (result.bootFail === 'wont_fit') this.board?.shake();
      this.time.delayedCall(200, () => this.board?.showErrors(cats));
    }
    new BootOverlay(this, this.cat, this.visit, result, this.safe.top + 40, (ok) => {
      if (ok) this.showPricing();
      else {
        this.time.delayedCall(2500, () => this.board?.clearErrors());
        if (this.board) tutorial(this, 'bootfail', [{
          rect: { x: this.board.rect.x, y: this.board.rect.y, w: this.board.rect.width, h: this.board.rect.height }, title: '부팅 실패! 😵',
          text: '빨갛게 표시된 부품이 문제예요. 탭해서 빼거나, 선반에서 맞는 부품을 끌어와 바꿔 보세요.\n실패할 때마다 시간이 더 흘러가요.',
        }]);
      }
    });
  }

  // ── 4. 가격 ──────────────────────────────────────────────────

  private showPricing() {
    const short = this.visit.stockShortage();
    if (short.length) { this.showShortage(); return; }
    const sheet = new PriceSheet(this, this.cat, this.visit, this.safe.bottom, {
      onBack: () => { sheet.root.destroy(); this.visit.backToAssembly(); },
      onOffer: (price) => {
        const handle = (r: ReturnType<Visit['offer']>) => {
          if (r.kind === 'counter') sheet.showCounter(r.price, r.round, (accept) => handle(this.visit.respond(accept)));
          else {
            sheet.root.destroy();
            this.showSaleResult();
          }
        };
        handle(this.visit.offer(price));
      },
    });
    this.time.delayedCall(320, () => tutorial(this, 'pricing', [
      { title: '💸 가격 정하기', text: '적정가 = 부품 시장가 + 조립·세팅비예요.\n적정가 근처면 손님이 만족하고, 싸게 주면 더 좋아해요.' },
      { text: '비싸게 받으면 돈은 많이 벌지만 별점과 평판이 떨어져요. 예산을 넘기면 흥정하거나 그냥 가버리기도 해요.\n흥정을 받아주면 손님이 기분 좋아해요!' },
    ]));
  }

  /** 대량 주문 등으로 재고가 모자랄 때: 퀵 주문으로 채우거나 수정 */
  private showShortage() {
    const short = this.visit.stockShortage();
    const qty = this.visit.request.quantity;
    const total = short.reduce((s, x) => s + this.session.quickOrderCost(x.part, x.need - x.have), 0);
    const canPay = this.session.state.money >= total;
    const root = this.add.container(0, 0).setDepth(420);
    const h = 180 + short.length * 24;
    const top = H / 2 - h / 2;
    const g = this.add.graphics();
    roundRect(g, 24, top, W - 48, h, 18, 0xffffff);
    root.add([dimmer(this, 0.5), g,
      text(this, W / 2, top + 18, `📦 재고가 모자라요 (${qty}대 주문)`, { size: 17, bold: true }).setOrigin(0.5, 0),
    ]);
    short.forEach((x, i) => {
      const y = top + 54 + i * 24;
      root.add(text(this, 44, y, x.part.name, { size: 13 }));
      root.add(text(this, W - 44, y, `${x.have}/${x.need}개`, { size: 13, bold: true, color: COLOR.bad }).setOrigin(1, 0));
    });
    const by = top + h - 44;
    root.add(text(this, W / 2, by - 50, canPay ? `퀵 주문하면 바로 받아요: ${formatWon(total)}` : `퀵 주문 ${formatWon(total)} — 돈이 모자라요`, { size: 12.5, color: canPay ? COLOR.sub : COLOR.bad }).setOrigin(0.5, 0));
    const bw = (W - 48 - 32 - 16) / 3;
    root.add(new Button(this, 40 + bw / 2, by, { w: bw, h: 48, label: '← 수정', fill: 0xece6da, color: COLOR.ink, size: 13 }, () => {
      root.destroy();
      this.visit.backToAssembly();
    }));
    root.add(new Button(this, 40 + bw * 1.5 + 8, by, { w: bw, h: 48, label: '돌려보내기', fill: 0xece6da, color: COLOR.ink, size: 13 }, () => {
      root.destroy();
      this.declineVisit();
    }));
    const ok = new Button(this, 40 + bw * 2.5 + 16, by, { w: bw, h: 48, label: '⚡ 퀵 주문', fill: COLOR.warn, size: 14 }, () => {
      for (const x of short) this.session.quickOrder(x.part, x.need - x.have);
      root.destroy();
      this.updateHud();
      this.refreshShelf(false);
      this.showPricing();
    });
    ok.setEnabled(canPay);
    root.add(ok);
  }

  // ── 5. 결과 ──────────────────────────────────────────────────

  private showSaleResult() {
    const r = this.visit.result!;
    const repBefore = this.session.state.reputation;
    const totals = this.session.completeVisit(r, this.visit);
    if (r.outcome === 'sold') { sfx('cash'); haptic('success'); } else { sfx('sad'); haptic('error'); }
    this.time.delayedCall(700, () => this.updateHud());
    const unlocked = unlocksBetween(this.cat, repBefore, totals.reputation);
    if (unlocked.tiers.length || unlocked.archetypes.length) {
      const msg = unlocked.tiers.length
        ? `🔓 ${unlocked.tiers.join('·')}티어 부품 해금! 마감 후 도매로 들여오세요`
        : `🔓 새 손님 해금: ${unlocked.archetypes.map((a) => a.name).join(', ')}`;
      this.time.delayedCall(1800, () => { sfx('unlock'); toast(this, msg, this.safe.top + 70, COLOR.accentDark); });
    }
    const nextLabel = this.session.canAcceptCustomer() ? '다음 손님 받기 →' : '영업 종료 →';
    showResult(this, this.cat, this.visit, r, totals, this.safe.top, () => {
      // 손님 퇴장 → 다음 손님
      this.cameras.main.fadeOut(180, 243, 235, 221);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.startVisit();
        this.cameras.main.fadeIn(220, 243, 235, 221);
      });
    }, nextLabel);
  }

  // ── 개발용 ───────────────────────────────────────────────────

  /** 최저가 정답을 조립대에 채움 (테스트·디버그용) */
  debugFillBest() {
    const req = this.visit.request;
    const sol = solveCheapest(this.cat, {
      targets: req.targets, prefs: req.prefs, filter: unlockedFilter(this.session.state.reputation, this.session.entitlements),
      locked: req.locked, existing: req.existing,
    });
    if (!sol) return false;
    this.visit.clear();
    for (const p of Object.values(sol.build)) if (p && !this.visit.isLocked((p as Part).category)) this.visit.place(p as Part);
    this.refreshAll();
    return true;
  }
}
