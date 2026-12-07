// 작은 팝업들: 부품 상세, 대화 다시 보기, 토스트
import Phaser from 'phaser';
import { CATEGORY_LABEL, formatWon, type Part } from '../../core';
import { COLOR, H, W } from '../config';
import { customerImage, partIcon } from '../assets';
import { specLines } from '../format';
import { Button, bubble, dimmer, roundRect, text } from '../ui';

export type PartPopupMode = 'add' | 'remove' | 'locked' | 'equipped';

export function showPartPopup(scene: Phaser.Scene, part: Part, mode: PartPopupMode, onAction: () => void) {
  const root = scene.add.container(0, 0).setDepth(500);
  const close = () => {
    scene.tweens.add({ targets: card, scale: 0.9, alpha: 0, duration: 120, onComplete: () => root.destroy() });
  };
  const dim = dimmer(scene, 0.45);
  dim.on('pointerup', close);
  const lines = specLines(part);
  const cw = 300;
  const ch = 150 + lines.length * 20 + 64;
  const cx = W / 2, cy = H / 2;
  const g = scene.add.graphics();
  roundRect(g, -cw / 2, -ch / 2, cw, ch, 18, 0xffffff);
  const icon = partIcon(scene, 0, -ch / 2 + 50, part.icon, part.color, 64);
  const iconBg = scene.add.graphics();
  roundRect(iconBg, -44, -ch / 2 + 10, 88, 80, 14, 0xf3ede2);
  const title = text(scene, 0, -ch / 2 + 98, part.name, { size: 16, bold: true, align: 'center', wrap: cw - 30 }).setOrigin(0.5, 0);
  const sub = text(scene, 0, -ch / 2 + 122, `${CATEGORY_LABEL[part.category]} · ${'★'.repeat(part.tier)}${'☆'.repeat(5 - part.tier)}`, { size: 12, color: COLOR.sub, align: 'center' }).setOrigin(0.5, 0);
  const body = text(scene, -cw / 2 + 22, -ch / 2 + 146, lines.map((l) => '· ' + l).join('\n'), { size: 13, lineSpacing: 6, wrap: cw - 40 });
  const priceY = ch / 2 - 92;
  const price = text(scene, -cw / 2 + 22, priceY, `시장가 ${formatWon(part.msrp)}  ·  도매가 ${formatWon(part.cost)}`, { size: 12, bold: true, color: COLOR.accentDark });
  const label = { add: '조립대에 담기', remove: '조립대에서 빼기', locked: '손님 부품이라 못 바꿔요', equipped: '이미 담겨 있어요' }[mode];
  const enabled = mode === 'add' || mode === 'remove';
  const btn = new Button(scene, 0, ch / 2 - 36, { w: cw - 40, h: 46, label, fill: mode === 'remove' ? COLOR.bad : COLOR.accent }, () => { onAction(); close(); });
  btn.setEnabled(enabled);
  const card = scene.add.container(cx, cy, [g, iconBg, icon, title, sub, body, price, btn]);
  card.setSize(cw, ch).setInteractive(); // 카드 탭은 닫히지 않게
  root.add([dim, card]);
  scene.tweens.add({ targets: card, scale: { from: 0.9, to: 1 }, alpha: { from: 0, to: 1 }, duration: 160, ease: 'Back.Out' });
  return root;
}

export function showDialogueReplay(scene: Phaser.Scene, custKey: string, name: string, lines: string[]) {
  const root = scene.add.container(0, 0).setDepth(500);
  const dim = dimmer(scene, 0.6);
  dim.on('pointerup', () => root.destroy());
  root.add(dim);
  root.add(text(scene, W / 2, 90, name, { size: 18, bold: true, color: 0xffffff }).setOrigin(0.5));
  root.add(customerImage(scene, 70, 250, custKey, 130));
  let y = 150;
  for (const l of lines) {
    const b = bubble(scene, 150, 0, l, { maxW: 220, tail: 'left', size: 14 });
    b.setPosition(150, y + b.height + 8);
    y += b.height + 14;
    root.add(b);
  }
  root.add(text(scene, W / 2, Math.max(y + 40, 330), '화면을 누르면 닫혀요', { size: 12, color: 0xdddddd }).setOrigin(0.5));
}

export function toast(scene: Phaser.Scene, msg: string, y = 120, color: number = COLOR.ink) {
  const t = text(scene, 0, 0, msg, { size: 13, bold: true, color: 0xffffff, align: 'center', wrap: 300 }).setOrigin(0.5);
  const g = scene.add.graphics();
  roundRect(g, -t.width / 2 - 14, -t.height / 2 - 8, t.width + 28, t.height + 16, 14, color, undefined, 1, 0.92);
  const c = scene.add.container(W / 2, y, [g, t]).setDepth(900).setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, y: y - 8, duration: 160 });
  scene.time.delayedCall(1500, () => scene.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => c.destroy() }));
}
