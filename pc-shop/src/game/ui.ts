// 공통 UI 위젯 (도형 기반 플레이스홀더)
import Phaser from 'phaser';
import { COLOR, FONT, ZOOM, css } from './config';
import { haptic, sfx, type SfxKey } from './audio';

export interface TextOpts {
  size?: number;
  color?: number;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  lineSpacing?: number;
}

export function text(scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${o.size ?? 14}px`,
    color: css(o.color ?? COLOR.ink),
    fontStyle: o.bold ? 'bold' : 'normal',
    align: o.align ?? 'left',
    lineSpacing: o.lineSpacing ?? 2,
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
  });
  t.setResolution(ZOOM);
  return t;
}

export function roundRect(
  g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number,
  fill: number, stroke?: number, strokeW = 1, alpha = 1,
) {
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, w, h, r);
  if (stroke !== undefined) {
    g.lineStyle(strokeW, stroke, 1);
    g.strokeRoundedRect(x, y, w, h, r);
  }
}

export interface ButtonOpts {
  w: number;
  h: number;
  label: string;
  fill?: number;
  color?: number;
  size?: number;
  radius?: number;
  /** 탭 소리 (null 이면 무음) */
  sfx?: SfxKey | null;
}

/** 탭하면 살짝 눌리는 버튼. 컨테이너 원점 = 버튼 중앙 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private enabled = true;
  private o: Required<Omit<ButtonOpts, 'sfx'>> & Pick<ButtonOpts, 'sfx'>;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOpts, onTap: () => void) {
    super(scene, x, y);
    this.o = { fill: COLOR.accent, color: 0xffffff, size: 15, radius: 12, ...opts };
    this.bg = scene.add.graphics();
    this.label = text(scene, 0, 0, this.o.label, { size: this.o.size, color: this.o.color, bold: true, align: 'center' }).setOrigin(0.5);
    this.add([this.bg, this.label]);
    this.draw();
    this.setSize(this.o.w, this.o.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => { if (this.enabled) this.setScale(0.95); });
    this.on('pointerout', () => this.setScale(1));
    this.on('pointerup', () => {
      if (!this.enabled) { sfx('error'); return; }
      this.setScale(1);
      if (this.o.sfx !== null) sfx(this.o.sfx ?? 'tap');
      haptic('light');
      onTap();
    });
    scene.add.existing(this);
  }

  private draw() {
    const { w, h, radius, fill } = this.o;
    this.bg.clear();
    roundRect(this.bg, -w / 2, -h / 2 + 3, w, h, radius, 0x000000, undefined, 1, 0.12);
    roundRect(this.bg, -w / 2, -h / 2, w, h, radius, this.enabled ? fill : 0xc9c3b8);
  }

  setLabel(s: string) { this.label.setText(s); return this; }
  setFill(fill: number) { this.o.fill = fill; this.draw(); return this; }
  setEnabled(v: boolean) { this.enabled = v; this.draw(); this.label.setAlpha(v ? 1 : 0.8); return this; }
}

/** 말풍선. 원점 = 꼬리 끝 */
export function bubble(
  scene: Phaser.Scene, x: number, y: number, str: string,
  o: { maxW?: number; fill?: number; stroke?: number; tail?: 'left' | 'right' | 'none'; size?: number } = {},
): Phaser.GameObjects.Container {
  const maxW = o.maxW ?? 250;
  const pad = 10;
  const t = text(scene, 0, 0, str, { size: o.size ?? 15, wrap: maxW - pad * 2 });
  const w = Math.min(maxW, t.width + pad * 2);
  const h = t.height + pad * 2;
  const tail = o.tail ?? 'left';
  const ox = tail === 'right' ? -w + 14 : tail === 'left' ? -14 : -w / 2;
  const oy = -h - 8;
  const g = scene.add.graphics();
  roundRect(g, ox, oy, w, h, 12, o.fill ?? 0xffffff, o.stroke ?? COLOR.panelLine, 1.5);
  if (tail !== 'none') {
    g.fillStyle(o.fill ?? 0xffffff, 1);
    g.lineStyle(1.5, o.stroke ?? COLOR.panelLine, 1);
    const tx = tail === 'left' ? 0 : 0;
    g.beginPath();
    g.moveTo(tx - 6, oy + h - 1);
    g.lineTo(tx, 0);
    g.lineTo(tx + 8, oy + h - 1);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.fillRect(tx - 5, oy + h - 3, 12, 3);
  }
  t.setPosition(ox + pad, oy + pad);
  const c = scene.add.container(x, y, [g, t]);
  c.setSize(w, h);
  return c;
}

/** 작은 태그 */
export function pill(scene: Phaser.Scene, x: number, y: number, str: string, fill: number, color: number = COLOR.ink, size = 11) {
  const t = text(scene, 0, 0, str, { size, color, bold: true });
  const w = t.width + 12, h = t.height + 4;
  const g = scene.add.graphics();
  roundRect(g, 0, 0, w, h, h / 2, fill);
  t.setPosition(6, 2);
  const c = scene.add.container(x, y, [g, t]);
  c.setSize(w, h);
  return c;
}

/** 화면 전체를 덮는 반투명 막 (뒤쪽 입력 차단) */
export function dimmer(scene: Phaser.Scene, alpha = 0.55) {
  const r = scene.add.rectangle(0, 0, 390, 844, COLOR.dim, alpha).setOrigin(0).setInteractive();
  return r;
}
