// 승진 컷씬: 대본(progress/cutscenes.ts)을 한 줄씩. 탭 = 글자 다 보이기 → 다음 줄.
// 끝나면(또는 건너뛰면) 본 것으로 저장하고 next 씬으로.

import Phaser from 'phaser';
import { fanfare, stampHit, voice } from '../audio/synth';
import { COLORS, GAME_W } from '../config';
import { haptics } from '../platform/haptics';
import { safeInsets } from '../platform/safeArea';
import { CUTSCENES, type CutLine, type Cutscene } from '../progress/cutscenes';
import { saveSeen } from '../progress/save';
import { engine } from '../services';
import { Boss, Person } from '../stage/art';
import { button, setupCamera, text } from '../ui/ui';

export interface CutsceneData {
  id: string;
  next: string;
  nextData?: object;
}

const NAME: Record<CutLine['who'], string> = { boss: '김부장', me: '나', narr: '' };
const CONFETTI = [0xffd23f, 0xe8473c, 0x4f8fe0, 0x4caf50, 0xff8ac2, 0xffffff];

export class CutsceneScene extends Phaser.Scene {
  private d!: CutsceneData;
  private cs!: Cutscene;
  private line = -1;
  private shown = 0;
  private full = '';
  private typing?: Phaser.Time.TimerEvent;
  private body!: Phaser.GameObjects.Text;
  private nameTag!: Phaser.GameObjects.Container;
  private nameText!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private boss!: Boss;
  private me!: Person;
  private card?: Phaser.GameObjects.Container;
  private readyAt = 0;
  private done = false;

  constructor() {
    super('Cutscene');
  }

  init(d: CutsceneData): void {
    this.d = d;
    this.cs = CUTSCENES[d.id];
    this.line = -1;
    this.done = false;
    this.card = undefined;
  }

  create(): void {
    setupCamera(this);
    if (!this.cs) {
      this.finish();
      return;
    }
    const ins = safeInsets(this.game.canvas);
    const cx = GAME_W / 2;
    this.backdrop(this.cs.bg);

    this.me = new Person(this, 105, 470, { shirt: 0x5b7bd5, scale: 1.7 });
    this.me.setFace('normal');
    this.boss = new Boss(this, 282, 440, 0.82, -1);
    this.boss.mood = 0.4;
    this.boss.update();
    this.boss.moveBubble(-999, -999);

    // 대사 창
    const by = 844 - ins.bottom - 120;
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x000000, 0.3).fillRoundedRect(16, by - 66, GAME_W - 32, 132, 16);
    g.fillStyle(COLORS.paper, 1).fillRoundedRect(16, by - 70, GAME_W - 32, 132, 16);
    this.body = text(this, 36, by - 46, '', 19, { color: COLORS.ink, origin: [0, 0], wrap: GAME_W - 72, bold: false }).setDepth(21);
    this.body.setLineSpacing(6);
    const tagBg = this.add.graphics();
    tagBg.fillStyle(0x3d4766, 1).fillRoundedRect(0, -16, 96, 32, 10);
    this.nameText = text(this, 48, 0, '', 15);
    this.nameTag = this.add.container(30, by - 74, [tagBg, this.nameText]).setDepth(22);
    this.more = text(this, GAME_W - 40, by + 44, '▼', 14, { color: '#7a7365' }).setDepth(21);
    this.tweens.add({ targets: this.more, y: by + 48, duration: 400, yoyo: true, repeat: -1 });

    // 제목 띠
    const band = this.add.container(cx, ins.top + 90).setDepth(30);
    const bg = this.add.graphics();
    bg.fillStyle(0x1b1f2a, 0.9).fillRect(-GAME_W / 2, -34, GAME_W, 68);
    bg.fillStyle(0xffd23f, 1).fillRect(-GAME_W / 2, -34, GAME_W, 4).fillRect(-GAME_W / 2, 30, GAME_W, 4);
    band.add([bg, text(this, 0, 0, this.cs.title, 28, { color: COLORS.gold })]);
    band.setScale(1, 0);
    this.tweens.add({ targets: band, scaleY: 1, duration: 220, ease: 'Back.Out' });
    this.tweens.add({ targets: band, alpha: 0, delay: 1800, duration: 400 });

    button(this, GAME_W - 70, ins.top + 30, 110, 36, '건너뛰기 ▶▶', () => this.finish(), { size: 13 }).setDepth(40);

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, objs: Phaser.GameObjects.GameObject[]) => {
      if (!objs.length) this.advance();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') this.advance();
      if (e.code === 'Escape') this.finish();
    };
    window.addEventListener('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onKey));

    this.readyAt = this.time.now + 250;
    this.time.delayedCall(450, () => this.nextLine());
  }

  private backdrop(kind: Cutscene['bg']): void {
    const g = this.add.graphics();
    const night = kind === 'night';
    g.fillStyle(night ? 0x232a45 : 0xd9d4c5, 1).fillRect(0, 0, GAME_W, 844);
    // 창문
    g.fillStyle(night ? 0x0e1430 : 0x9fc6e8, 1).fillRoundedRect(40, 150, 310, 200, 8);
    if (night) {
      g.fillStyle(0xffd23f, 0.8);
      for (let i = 0; i < 40; i++) g.fillRect(52 + ((i * 53) % 290), 230 + ((i * 37) % 110), 8, 10);
      g.fillStyle(0x1b2140, 1).fillRect(40, 300, 310, 50);
    } else {
      g.fillStyle(0xffffff, 0.35);
      for (let y = 160; y < 345; y += 16) g.fillRect(44, y, 302, 5); // 블라인드
    }
    g.lineStyle(6, night ? 0x3a4366 : 0xb9b2a0, 1).strokeRoundedRect(40, 150, 310, 200, 8);
    // 바닥 + 책상
    g.fillStyle(night ? 0x1a1f36 : 0xb8ae98, 1).fillRect(0, 560, GAME_W, 300);
    g.fillStyle(night ? 0x4a3f36 : 0x8b6a4f, 1).fillRoundedRect(190, 520, 190, 24, 6);
    g.fillStyle(night ? 0x3a3129 : 0x74563f, 1).fillRect(204, 544, 16, 70).fillRect(350, 544, 16, 70);
    // 화분
    g.fillStyle(0x6d4c41, 1).fillRect(16, 500, 40, 50);
    g.fillStyle(0x4caf50, 1).fillCircle(36, 488, 22).fillCircle(22, 470, 14).fillCircle(50, 468, 14);
  }

  private advance(): void {
    if (this.done || this.time.now < this.readyAt) return;
    if (this.shown < this.full.length) {
      this.typing?.remove();
      this.shown = this.full.length;
      this.body.setText(this.full);
      this.more.setVisible(true);
      return;
    }
    this.nextLine();
  }

  private nextLine(): void {
    if (this.done) return;
    this.card?.destroy();
    this.card = undefined;
    this.line++;
    const l = this.cs.lines[this.line];
    if (!l) {
      this.finish();
      return;
    }
    this.typing?.remove();
    this.full = l.text;
    this.shown = 0;
    this.body.setText('');
    this.more.setVisible(false);
    this.body.setColor(l.who === 'narr' ? '#5d6884' : COLORS.ink);
    this.nameTag.setVisible(l.who !== 'narr');
    this.nameText.setText(NAME[l.who]);

    // 말하는 쪽이 통통
    const who = l.who === 'boss' ? this.boss.root : l.who === 'me' ? this.me.root : null;
    if (who) {
      this.tweens.killTweensOf(who);
      const y0 = l.who === 'boss' ? 440 : 470;
      who.setY(y0);
      this.tweens.add({ targets: who, y: y0 - 10, duration: 90, yoyo: true, repeat: 1 });
    }
    if (l.who === 'me') this.me.setFace(l.text.includes('(') || l.text.includes('?!') ? 'shock' : 'happy');
    if (l.who === 'boss') {
      this.boss.mood = l.fx === 'shake' ? -0.3 : 0.6;
      this.boss.update();
    }

    if (l.fx === 'shake') {
      this.cameras.main.shake(260, 0.01);
      haptics.impact('medium');
    }
    if (l.fx === 'confetti') this.confetti();
    if (l.fx === 'promote') this.promote(l.from ?? '', l.to ?? '');

    const ctx = engine.ctx;
    const pitch = l.who === 'boss' ? 110 : l.who === 'me' ? 230 : 0;
    this.typing = this.time.addEvent({
      delay: 32,
      repeat: this.full.length - 1,
      callback: () => {
        if (this.shown >= this.full.length) return;
        this.shown++;
        this.body.setText(this.full.slice(0, this.shown));
        if (pitch && this.shown % 3 === 1 && this.full[this.shown - 1].trim()) voice(ctx, engine.sfx, ctx.currentTime, pitch * (0.9 + Math.random() * 0.2), 0.06, 0.05);
        if (this.shown >= this.full.length) this.more.setVisible(true);
      },
    });
  }

  /** 명함 직급이 바뀌는 연출 */
  private promote(from: string, to: string): void {
    const c = this.add.container(GAME_W / 2, 300).setDepth(25).setAngle(-4);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(-136, -72, 272, 150, 10);
    g.fillStyle(0xffffff, 1).fillRoundedRect(-136, -78, 272, 150, 10);
    g.fillStyle(COLORS.accent, 1).fillRect(-136, -78, 8, 150);
    const dept = text(this, -110, -52, '(주)칼박자 영업2팀', 13, { color: '#7a7365', origin: [0, 0.5], bold: false });
    const name = text(this, -110, -4, '김', 34, { color: COLORS.ink, origin: [0, 0.5] });
    const rank = text(this, -66, 0, from, 24, { color: '#3d4766', origin: [0, 0.5] });
    const tel = text(this, -110, 44, 'T. 02-1234-5678 (내선 6시)', 11, { color: '#9a9384', origin: [0, 0.5], bold: false });
    c.add([g, dept, name, rank, tel]);
    c.setScale(0.2).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 260, ease: 'Back.Out' });

    const seal = this.add.container(70, 10).setAngle(-14).setAlpha(0).setScale(2.4);
    const sg = this.add.graphics();
    sg.lineStyle(5, COLORS.accent, 1).strokeCircle(0, 0, 40);
    seal.add([sg, text(this, 0, 0, '승진', 22, { color: COLORS.accentCss })]);
    c.add(seal);
    this.time.delayedCall(700, () => {
      if (!c.scene) return;
      this.tweens.add({
        targets: seal,
        alpha: 1,
        scale: 1,
        duration: 130,
        ease: 'Quad.In',
        onComplete: () => {
          const now = engine.ctx.currentTime;
          stampHit(engine.ctx, engine.sfx, now, true);
          fanfare(engine.ctx, engine.sfx, now + 0.12, true);
          haptics.impact('heavy');
          this.cameras.main.shake(140, 0.008);
          rank.setText(to).setColor(COLORS.accentCss);
          rank.setScale(1.6);
          this.tweens.add({ targets: rank, scale: 1, duration: 200, ease: 'Back.Out' });
          this.me.setFace('happy');
          this.confetti();
        },
      });
    });
    this.card = c;
  }

  private confetti(): void {
    for (let i = 0; i < 50; i++) {
      const r = this.add
        .rectangle(Math.random() * GAME_W, -20 - Math.random() * 200, 8, 12, CONFETTI[i % CONFETTI.length])
        .setDepth(35)
        .setAngle(Math.random() * 180);
      this.tweens.add({
        targets: r,
        y: 900,
        x: r.x + (Math.random() - 0.5) * 120,
        angle: r.angle + 360 + Math.random() * 360,
        duration: 1600 + Math.random() * 1200,
        ease: 'Sine.In',
        onComplete: () => r.destroy(),
      });
    }
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.typing?.remove();
    if (this.cs) saveSeen(this.d.id);
    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.time.delayedCall(240, () => this.scene.start(this.d.next, this.d.nextData));
  }
}
