// 가운데 뜨는 안내 창. 바깥(어두운 부분)을 탭하면 닫힘.
import Phaser from 'phaser';
import { H, W, textStyle } from '../layout';
import { Button } from './Button';

export interface ModalButton {
  label: string;
  color?: number;
  disabled?: boolean;
  /** false 를 돌려주면 창을 닫지 않음 */
  onClick?: () => void | boolean;
}

export interface ModalOptions {
  title: string;
  subtitle?: string;
  body: string;
  icon?: string;
  buttons: ModalButton[];
  /** 창이 닫힐 때 (버튼이든 바깥 탭이든) 한 번 */
  onClose?: () => void;
  /** false 면 바깥을 탭해도 안 닫힘 */
  dismissable?: boolean;
}

export function showModal(scene: Phaser.Scene, opt: ModalOptions): Phaser.GameObjects.Container {
  const pw = W - 50;
  const root = scene.add.container(0, 0).setDepth(2000);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.destroy();
    opt.onClose?.();
  };
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
  if (opt.dismissable !== false) dim.on('pointerup', close);
  root.add(dim);

  const items: Phaser.GameObjects.GameObject[] = [];
  let y = 22;
  if (opt.icon) {
    items.push(scene.add.text(W / 2, y + 22, opt.icon, textStyle(40)).setOrigin(0.5));
    y += 54;
  }
  items.push(scene.add.text(W / 2, y, opt.title, textStyle(20, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5, 0));
  y += 30;
  if (opt.subtitle) {
    items.push(scene.add.text(W / 2, y, opt.subtitle, textStyle(12, '#b0bec5')).setOrigin(0.5, 0));
    y += 22;
  }
  const body = scene.add
    .text(W / 2, y + 4, opt.body, textStyle(15, '#eceff1', { align: 'center', wordWrap: { width: pw - 40 }, lineSpacing: 5 }))
    .setOrigin(0.5, 0);
  items.push(body);
  y += body.height + 24;

  const btnH = 44;
  const cols = Math.min(opt.buttons.length, 2);
  const bw = (pw - 32 - (cols - 1) * 8) / cols;
  const rows = Math.ceil(opt.buttons.length / cols);
  const btnTop = y;
  y += rows * (btnH + 8) + 8;
  const ph = y;
  const py = H / 2 - ph / 2;

  const panel = scene.add.graphics();
  panel.fillStyle(0x263238).fillRoundedRect(W / 2 - pw / 2, py, pw, ph, 16);
  panel.lineStyle(2, 0xffd54f, 0.6).strokeRoundedRect(W / 2 - pw / 2, py, pw, ph, 16);
  // 패널 자체를 탭해도 닫히지 않게
  const blocker = scene.add.rectangle(W / 2, py + ph / 2, pw, ph, 0, 0).setInteractive();
  root.add([panel, blocker]);
  for (const it of items) {
    (it as Phaser.GameObjects.Text).y += py;
    root.add(it);
  }
  opt.buttons.forEach((b, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const bx = W / 2 - pw / 2 + 16 + bw / 2 + col * (bw + 8);
    const by = py + btnTop + btnH / 2 + row * (btnH + 8);
    const btn = new Button(
      scene,
      bx,
      by,
      bw,
      btnH,
      b.label,
      () => {
        if (b.disabled) return;
        if (b.onClick?.() !== false) close();
      },
      b.color ? { off: b.color, on: b.color } : undefined,
    );
    if (b.disabled) btn.setAlpha(0.4);
    root.add(btn);
  });
  root.setAlpha(0);
  scene.tweens.add({ targets: root, alpha: 1, duration: 150 });
  return root;
}

/** 잠깐 떴다 사라지는 안내 문구 */
export function flashMessage(scene: Phaser.Scene, text: string, y = H / 2, color = '#ffffff') {
  const t = scene.add
    .text(W / 2, y, text, textStyle(18, color, { fontStyle: 'bold', stroke: '#000000', strokeThickness: 5, align: 'center' }))
    .setOrigin(0.5)
    .setDepth(3000);
  scene.tweens.add({ targets: t, y: y - 30, alpha: 0, delay: 900, duration: 400, onComplete: () => t.destroy() });
}
