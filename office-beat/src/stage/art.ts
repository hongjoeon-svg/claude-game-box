// 도형으로 그리는 캐릭터 플레이스홀더. 과장된 표정이 핵심.

import Phaser from 'phaser';
import { COLORS } from '../config';
import { text } from '../ui/ui';

const SKIN = 0xf2c9a0;

/** 부장님: 안경 + 넥타이 + 옆머리만 남은 대머리. mood -1(화남) ~ +1(흐뭇) */
export class Boss {
  readonly root: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly bubble: Phaser.GameObjects.Container;
  private readonly bubbleText: Phaser.GameObjects.Text;
  private bubbleUntil = 0;
  private drawn = NaN;
  private shock = 0;
  mood = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    scale = 1,
    bubbleSide: 1 | -1 = 1,
  ) {
    const body = scene.add.graphics();
    body.fillStyle(0x3d4766, 1).fillRoundedRect(-70, 40, 140, 120, 30);
    body.fillStyle(0xffffff, 1).fillTriangle(-16, 40, 16, 40, 0, 70);
    body.fillStyle(COLORS.accent, 1).fillTriangle(-6, 44, 6, 44, 0, 90);
    body.fillStyle(SKIN, 1).fillCircle(0, -10, 58);
    body.fillStyle(0x2b2b2b, 1).fillEllipse(-46, -40, 22, 40).fillEllipse(46, -40, 22, 40);
    body.fillStyle(0xffffff, 0.35).fillEllipse(-14, -52, 26, 12); // 대머리 광택
    this.face = scene.add.graphics();
    this.root = scene.add.container(x, y, [body, this.face]).setScale(scale);

    const bg = scene.add.graphics();
    bg.fillStyle(0xffffff, 1).fillRoundedRect(-95, -28, 190, 56, 16);
    bg.fillTriangle(-10 * bubbleSide, 26, 10 * bubbleSide, 26, -22 * bubbleSide, 44);
    this.bubbleText = text(scene, 0, 0, '', 16, { color: COLORS.ink, wrap: 176 });
    this.bubble = scene.add.container(x + 100 * scale * bubbleSide, y - 115 * scale, [bg, this.bubbleText]).setVisible(false).setDepth(40);
    this.draw();
  }

  /** 말풍선. 여러 줄 중 하나를 고르면 무작위 */
  say(lines: string | string[], ms = 1100): void {
    const s = typeof lines === 'string' ? lines : lines[Math.floor(Math.random() * lines.length)];
    this.bubbleText.setText(s);
    this.bubble.setVisible(true).setScale(0.6);
    this.scene.tweens.add({ targets: this.bubble, scale: 1, duration: 120, ease: 'Back.Out' });
    this.bubbleUntil = performance.now() + ms;
  }

  get talking(): boolean {
    return this.bubble.visible;
  }

  /** 기분 변화 + 깜짝 놀람 연출 */
  react(delta: number): void {
    this.mood = Phaser.Math.Clamp(this.mood + delta, -1, 1);
    if (delta < -0.2) this.shock = performance.now();
  }

  moveBubble(x: number, y: number): void {
    this.bubble.setPosition(x, y);
  }

  update(): void {
    this.mood *= 0.995;
    if (this.bubble.visible && performance.now() > this.bubbleUntil) this.bubble.setVisible(false);
    this.draw();
  }

  private draw(): void {
    const shocked = performance.now() - this.shock < 350;
    const m = shocked ? -9 : Math.round(this.mood * 4) / 4;
    if (m === this.drawn) return;
    this.drawn = m;
    const g = this.face;
    g.clear();
    g.lineStyle(4, 0x1b1f2a, 1);
    g.strokeRoundedRect(-44, -26, 36, 26, 6).strokeRoundedRect(8, -26, 36, 26, 6).lineBetween(-8, -14, 8, -14);
    if (shocked) {
      // 눈이 안경 밖으로 튀어나올 듯
      g.fillStyle(0xffffff, 1).fillCircle(-26, -13, 11).fillCircle(26, -13, 11);
      g.fillStyle(0x1b1f2a, 1).fillCircle(-26, -13, 4).fillCircle(26, -13, 4);
      g.lineStyle(5, 0x2b2b2b, 1).lineBetween(-44, -48, -10, -42).lineBetween(10, -42, 44, -48);
      g.fillStyle(0x7a3b2e, 1).fillEllipse(0, 28, 26, 22);
      return;
    }
    g.fillStyle(0x1b1f2a, 1).fillCircle(-26, -13, 4).fillCircle(26, -13, 4);
    const tilt = -m * 8;
    g.lineStyle(5, 0x2b2b2b, 1).lineBetween(-44, -38 + tilt, -10, -38 - tilt).lineBetween(10, -38 - tilt, 44, -38 + tilt);
    g.lineStyle(5, 0x7a3b2e, 1);
    g.beginPath();
    const curve = m * 14;
    g.moveTo(-20, 22);
    for (let i = 1; i <= 10; i++) g.lineTo(-20 + i * 4, 22 + curve * Math.sin((i / 10) * Math.PI));
    g.strokePath();
    if (m <= -0.75) {
      // 이마 핏대
      g.lineStyle(3, COLORS.accent, 1).lineBetween(22, -58, 30, -50).lineBetween(30, -58, 22, -50);
    }
  }
}

export type Face = 'normal' | 'happy' | 'shock' | 'sad' | 'sneaky' | 'drunk';

export interface PersonOpts {
  shirt?: number;
  hair?: number;
  tie?: number | null;
  /** 여성 캐릭터: 긴 머리 */
  long?: boolean;
  scale?: number;
}

/** 직장인 동료 (나 포함). 머리 + 몸통 + 표정 */
export class Person {
  readonly root: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Graphics;
  private current: Face | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, o: PersonOpts = {}) {
    const g = scene.add.graphics();
    const shirt = o.shirt ?? 0x5b7bd5;
    if (o.long) g.fillStyle(o.hair ?? 0x3a2a20, 1).fillRoundedRect(-30, -62, 60, 70, 24);
    g.fillStyle(shirt, 1).fillRoundedRect(-30, 0, 60, 64, 20);
    if (o.tie !== null) g.fillStyle(o.tie ?? 0x2c3550, 1).fillTriangle(-5, 2, 5, 2, 0, 34);
    g.fillStyle(SKIN, 1).fillCircle(0, -26, 28);
    g.fillStyle(o.hair ?? 0x2b2018, 1);
    g.slice(0, -30, 29, Math.PI, 0, false).fillPath();
    this.face = scene.add.graphics();
    this.root = scene.add.container(x, y, [g, this.face]).setScale(o.scale ?? 1);
    this.setFace('normal');
  }

  setFace(f: Face): this {
    if (f === this.current) return this;
    this.current = f;
    const g = this.face;
    g.clear();
    const ink = 0x1b1f2a;
    switch (f) {
      case 'happy':
        g.lineStyle(3, ink, 1);
        g.beginPath().arc(-10, -24, 5, Math.PI, 0).strokePath();
        g.beginPath().arc(10, -24, 5, Math.PI, 0).strokePath();
        g.fillStyle(0x7a3b2e, 1).slice(0, -14, 9, 0, Math.PI, false).fillPath();
        g.fillStyle(0xff8a8a, 0.5).fillCircle(-17, -15, 5).fillCircle(17, -15, 5);
        break;
      case 'shock':
        g.fillStyle(0xffffff, 1).fillCircle(-10, -26, 7).fillCircle(10, -26, 7);
        g.fillStyle(ink, 1).fillCircle(-10, -26, 2.5).fillCircle(10, -26, 2.5);
        g.fillStyle(0x7a3b2e, 1).fillEllipse(0, -10, 10, 12);
        break;
      case 'sad':
        g.lineStyle(3, ink, 1).lineBetween(-15, -30, -6, -27).lineBetween(15, -30, 6, -27);
        g.fillStyle(ink, 1).fillCircle(-10, -22, 2.5).fillCircle(10, -22, 2.5);
        g.beginPath().arc(0, -6, 7, Math.PI * 1.15, Math.PI * 1.85).strokePath();
        g.fillStyle(0x7cc6ff, 0.9).fillEllipse(-13, -14, 4, 8);
        break;
      case 'sneaky':
        g.lineStyle(3, ink, 1).lineBetween(-15, -24, -5, -24).lineBetween(5, -24, 15, -24);
        g.fillStyle(ink, 1).fillCircle(-7, -24, 2.5).fillCircle(13, -24, 2.5);
        g.lineBetween(-6, -12, 6, -14);
        break;
      case 'drunk':
        g.lineStyle(3, ink, 1);
        g.lineBetween(-14, -28, -6, -22).lineBetween(-14, -22, -6, -28);
        g.lineBetween(6, -28, 14, -22).lineBetween(6, -22, 14, -28);
        g.fillStyle(0xff6b6b, 0.55).fillCircle(-17, -15, 7).fillCircle(17, -15, 7).fillCircle(0, -18, 4);
        g.beginPath().arc(0, -12, 6, 0.1, Math.PI - 0.1).strokePath();
        break;
      default:
        g.fillStyle(ink, 1).fillCircle(-10, -25, 3).fillCircle(10, -25, 3);
        g.lineStyle(3, ink, 1).lineBetween(-5, -12, 5, -12);
    }
    return this;
  }
}

/** 판정 직후 화면 한 곳에 잠깐 튀어나오는 글자 ("쾅!", "위하여!" 등) */
export function burst(scene: Phaser.Scene, x: number, y: number, s: string, size = 28, color = '#ffffff', ms = 450): void {
  const t = text(scene, x, y, s, size, { color }).setDepth(60).setScale(0.5);
  t.setStroke('#1b1f2a', 5);
  scene.tweens.add({ targets: t, scale: 1, duration: 110, ease: 'Back.Out' });
  scene.tweens.add({ targets: t, alpha: 0, y: y - 24, delay: ms, duration: 220, onComplete: () => t.destroy() });
}

/** 땀방울 / 하트 같은 작은 연출 */
export function sweat(scene: Phaser.Scene, x: number, y: number): void {
  const g = scene.add.graphics().setDepth(60);
  g.fillStyle(0x7cc6ff, 1).fillCircle(0, 0, 6).fillTriangle(-6, -1, 6, -1, 0, -13);
  g.setPosition(x, y);
  scene.tweens.add({ targets: g, y: y + 24, alpha: 0, duration: 500, onComplete: () => g.destroy() });
}
