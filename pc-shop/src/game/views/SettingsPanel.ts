// 설정 창: 효과음 / 배경음악 / 진동 / 튜토리얼 다시 보기
import Phaser from 'phaser';
import type { ShopSession } from '../../core';
import { COLOR, H, W } from '../config';
import { settings, type Settings } from '../settings';
import { sfx } from '../audio';
import { Button, dimmer, roundRect, text } from '../ui';
import { toast } from './Popups';

export function showSettings(scene: Phaser.Scene) {
  const root = scene.add.container(0, 0).setDepth(800);
  const dim = dimmer(scene, 0.55);
  dim.on('pointerup', () => root.destroy());
  const ch = 360, top = H / 2 - ch / 2;
  const g = scene.add.graphics();
  roundRect(g, 30, top, W - 60, ch, 18, 0xffffff);
  root.add([dim, g, text(scene, W / 2, top + 20, '⚙️ 설정', { size: 18, bold: true }).setOrigin(0.5, 0)]);

  const rows: [keyof Settings, string][] = [['sfx', '🔊 효과음'], ['bgm', '🎵 배경음악'], ['haptics', '📳 진동']];
  rows.forEach(([key, label], i) => {
    const y = top + 70 + i * 54;
    root.add(text(scene, 54, y + 6, label, { size: 15 }));
    const btn = new Button(scene, W - 54 - 40, y + 14, { w: 80, h: 36, label: '', size: 14, sfx: null }, () => {
      settings.set({ [key]: !settings.get()[key] });
      paint();
      sfx('pop');
    });
    const paint = () => {
      const on = settings.get()[key];
      btn.setLabel(on ? '켜짐' : '꺼짐').setFill(on ? COLOR.ok : 0xc9c3b8);
    };
    paint();
    root.add(btn);
  });

  const session = scene.registry.get('session') as ShopSession | undefined;
  root.add(new Button(scene, W / 2, top + ch - 96, { w: W - 100, h: 42, label: '📖 튜토리얼 다시 보기', fill: 0xe3ecff, color: COLOR.accentDark, size: 14 }, () => {
    if (session) session.state.tutorial = [];
    scene.registry.set('tutorialOff', false);
    toast(scene, '다음 화면부터 튜토리얼이 다시 나와요', H / 2 + ch / 2 + 30);
  }));
  root.add(new Button(scene, W / 2, top + ch - 42, { w: W - 100, h: 44, label: '닫기', fill: 0xece6da, color: COLOR.ink, size: 14 }, () => root.destroy()));
  return root;
}

/** 화면 구석에 놓는 작은 ⚙️ 버튼 */
export function settingsButton(scene: Phaser.Scene, x: number, y: number) {
  return new Button(scene, x, y, { w: 40, h: 40, label: '⚙️', fill: 0xffffff, color: COLOR.ink, size: 18, radius: 20 }, () => showSettings(scene)).setDepth(310);
}
