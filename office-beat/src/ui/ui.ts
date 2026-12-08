// 공용 UI 도우미. 게임 좌표는 항상 390×844 디자인 단위.
// 레티나에서 선명하게 보이도록 내부 해상도를 RES배로 키우고 카메라 줌으로 맞춘다.

import Phaser from 'phaser';
import { COLORS, FONT, GAME_H, GAME_W } from '../config';

export const RES = Math.min(3, Math.max(2, Math.round(window.devicePixelRatio || 1)));

export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RES);
  cam.centerOn(GAME_W / 2, GAME_H / 2);
}

/** DOM 좌표 → 게임(디자인) 좌표 */
export function toDesign(scene: Phaser.Scene, clientX: number, clientY: number): { x: number; y: number } {
  const r = scene.game.canvas.getBoundingClientRect();
  return { x: ((clientX - r.left) / r.width) * GAME_W, y: ((clientY - r.top) / r.height) * GAME_H };
}

export interface TextOpts {
  color?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  origin?: [number, number];
  wrap?: number;
  lineSpacing?: number;
}

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size: number, o: TextOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color: o.color ?? COLORS.text,
    fontStyle: o.bold === false ? 'normal' : 'bold',
    align: o.align ?? 'center',
    resolution: RES,
    lineSpacing: o.lineSpacing ?? 4,
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
  });
  const [ox, oy] = o.origin ?? [0.5, 0.5];
  t.setOrigin(ox, oy);
  return t;
}

export interface ButtonOpts {
  fill?: number;
  textColor?: string;
  size?: number;
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  o: ButtonOpts = {},
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.25);
  g.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 14);
  g.fillStyle(o.fill ?? COLORS.panel, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  const t = text(scene, 0, 0, label, o.size ?? 18, { color: o.textColor });
  const c = scene.add.container(x, y, [g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => c.setScale(0.96));
  c.on('pointerout', () => c.setScale(1));
  c.on('pointerup', () => {
    c.setScale(1);
    onClick();
  });
  return c;
}

export function fmtMs(sec: number): string {
  const ms = Math.round(sec * 1000);
  return `${ms > 0 ? '+' : ''}${ms}ms`;
}
