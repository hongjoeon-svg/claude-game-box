// 공용 UI 도우미. 게임 좌표는 항상 390×844 디자인 단위.
// 레티나에서 선명하게 보이도록 내부 해상도를 RES배로 키우고 카메라 줌으로 맞춘다.

import Phaser from 'phaser';
import { uiTap } from '../audio/synth';
import { COLORS, FONT, GAME_H, GAME_W } from '../config';
import { engine } from '../services';

export const RES = Math.min(3, Math.max(2, Math.round(window.devicePixelRatio || 1)));

export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RES);
  cam.centerOn(GAME_W / 2, GAME_H / 2);
  cam.fadeIn(160, 0, 0, 0);
  // 페이드가 끝나도 효과가 남아 매 프레임 전체 화면을 한 번 더 그린다 (헤드리스에서 FPS 40% 손해) → 끝나면 지운다
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, () => cam.fadeEffect.reset());
}

/** 버튼 "톡" (오디오가 아직 잠겨 있으면 조용히 넘어감) */
export function clickSound(high = false): void {
  if (engine.ctx.state !== 'running') return;
  uiTap(engine.ctx, engine.sfx, engine.ctx.currentTime, high);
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
  return pressable(c, w, h, onClick);
}

/** 컨테이너를 버튼처럼: 누른 것도 이 버튼이어야 동작 (이전 화면에서 누른 손가락을 떼는 순간 새 화면 버튼이 눌리는 문제 방지) */
export function pressable(c: Phaser.GameObjects.Container, w: number, h: number, onClick: () => void): Phaser.GameObjects.Container {
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  let armed = false;
  const base = c.scale;
  c.on('pointerdown', () => {
    armed = true;
    c.setScale(base * 0.96);
  });
  c.on('pointerout', () => {
    armed = false;
    c.setScale(base);
  });
  c.on('pointerup', () => {
    c.setScale(base);
    if (!armed) return;
    armed = false;
    clickSound();
    onClick();
  });
  return c;
}

export function setButtonLabel(b: Phaser.GameObjects.Container, label: string): void {
  (b.list[1] as Phaser.GameObjects.Text).setText(label);
}

/** 잠깐 떴다 사라지는 안내 문구 */
export function toast(scene: Phaser.Scene, msg: string, y = 140, ms = 1800): void {
  const t = text(scene, GAME_W / 2, y, msg, 15, { wrap: 330 }).setDepth(200);
  const bg = scene.add
    .rectangle(GAME_W / 2, y, Math.min(350, t.width + 28), t.height + 16, 0x000000, 0.75)
    .setDepth(199);
  scene.tweens.add({ targets: [t, bg], alpha: 0, delay: ms, duration: 300, onComplete: () => { t.destroy(); bg.destroy(); } });
}

export function fmtMs(sec: number): string {
  const ms = Math.round(sec * 1000);
  return `${ms > 0 ? '+' : ''}${ms}ms`;
}
