// 조립대: 카테고리별 슬롯 8칸 (드롭 대상)
import Phaser from 'phaser';
import { CATEGORY_LABEL, type Build, type Category } from '../../core';
import { COLOR } from '../config';
import { partIcon } from '../assets';
import { keySpec } from '../format';
import { roundRect, text } from '../ui';

/** 화면 배치 순서: 연관 부품끼리 나란히 */
export const BOARD_ORDER: Category[] = ['cpu', 'cooler', 'mobo', 'ram', 'gpu', 'ssd', 'psu', 'case'];

const COLS = 2;
const GAP = 7;

interface Slot {
  c: Category;
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  icon?: Phaser.GameObjects.Image;
  title: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  spec: Phaser.GameObjects.Text;
  lock: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Container;
  rect: Phaser.Geom.Rectangle;
  state: { filled: boolean; locked: boolean; highlight: boolean; error: boolean; optional: boolean };
}

export class Board {
  readonly root: Phaser.GameObjects.Container;
  readonly rect: Phaser.Geom.Rectangle;
  private slots = new Map<Category, Slot>();
  private panel: Phaser.GameObjects.Graphics;
  readonly slotW: number;
  readonly slotH: number;

  constructor(private scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
    this.root = scene.add.container(0, 0);
    this.rect = new Phaser.Geom.Rectangle(x, y, w, h);
    this.panel = scene.add.graphics();
    this.root.add(this.panel);
    roundRect(this.panel, x, y, w, h, 16, 0xdccdb3);
    roundRect(this.panel, x + 4, y + 4, w - 8, h - 8, 13, 0xeee4d3);

    const pad = 9;
    this.slotW = (w - pad * 2 - GAP) / COLS;
    this.slotH = (h - pad * 2 - GAP * 3) / 4;
    BOARD_ORDER.forEach((c, i) => {
      const sx = x + pad + (i % COLS) * (this.slotW + GAP);
      const sy = y + pad + Math.floor(i / COLS) * (this.slotH + GAP);
      this.slots.set(c, this.makeSlot(c, sx, sy));
    });
  }

  private makeSlot(c: Category, x: number, y: number): Slot {
    const s = this.scene;
    const bg = s.add.graphics();
    const title = text(s, 8, 6, CATEGORY_LABEL[c], { size: 11, color: COLOR.sub, bold: true });
    const name = text(s, 50, 18, '', { size: 12, bold: true, wrap: this.slotW - 56 });
    const spec = text(s, 50, 0, '', { size: 10, color: COLOR.sub });
    const lock = s.add.image(this.slotW - 12, 12, 'ui_lock').setDisplaySize(12, 13).setVisible(false);
    const badge = s.add.container(this.slotW - 6, 5);
    const box = s.add.container(x, y, [bg, title, name, spec, lock, badge]);
    box.setSize(this.slotW, this.slotH);
    this.root.add(box);
    const slot: Slot = {
      c, box, bg, title, name, spec, lock, badge,
      rect: new Phaser.Geom.Rectangle(x, y, this.slotW, this.slotH),
      state: { filled: false, locked: false, highlight: false, error: false, optional: c === 'gpu' || c === 'cooler' },
    };
    this.drawSlot(slot);
    return slot;
  }

  private drawSlot(sl: Slot) {
    const { filled, locked, highlight, error } = sl.state;
    const g = sl.bg;
    g.clear();
    const fill = locked ? COLOR.locked : filled ? 0xffffff : COLOR.slotEmpty;
    const stroke = error ? COLOR.bad : highlight ? COLOR.accent : filled ? COLOR.panelLine : 0xd6cbb6;
    roundRect(g, 0, 0, this.slotW, this.slotH, 10, fill, stroke, error || highlight ? 3 : 1.5);
    if (!filled) {
      // 빈 칸: 점선 느낌 + 안내
      g.lineStyle(1, 0xcfc3ad, 1);
      for (let i = 12; i < this.slotW - 12; i += 8) g.lineBetween(i, this.slotH - 8, i + 4, this.slotH - 8);
    }
  }

  refresh(build: Build, isLocked: (c: Category) => boolean, optionalHint: Partial<Record<Category, string>> = {}) {
    for (const sl of this.slots.values()) {
      const p = build[sl.c];
      sl.state.filled = !!p;
      sl.state.locked = isLocked(sl.c);
      sl.icon?.destroy();
      sl.icon = undefined;
      sl.lock.setVisible(sl.state.locked);
      if (p) {
        sl.icon = partIcon(this.scene, 26, this.slotH / 2 + 5, p.icon, p.color, 34);
        sl.box.addAt(sl.icon, 1);
        sl.name.setText(p.name).setPosition(50, 19);
        // 이름이 두 줄이면 스펙을 아래로
        sl.spec.setText(keySpec(p)).setPosition(50, 19 + sl.name.height + 1);
        if (sl.spec.y + sl.spec.height > this.slotH - 2) sl.spec.setVisible(false); else sl.spec.setVisible(true);
      } else {
        sl.name.setText('');
        sl.spec.setVisible(true).setText(optionalHint[sl.c] ?? (sl.state.optional ? '조건부 필요' : '필수')).setPosition(8, this.slotH / 2 - 2);
      }
      this.drawSlot(sl);
    }
  }

  /** 슬롯 오른쪽 위 작은 표시 (수리 진단 결과 등) */
  setBadges(badges: Partial<Record<Category, { text: string; color: number }>>) {
    for (const sl of this.slots.values()) {
      sl.badge.removeAll(true);
      const b = badges[sl.c];
      if (!b) continue;
      const t = text(this.scene, 0, 0, b.text, { size: 10, bold: true, color: 0xffffff });
      const g = this.scene.add.graphics();
      roundRect(g, -t.width - 10, 0, t.width + 10, t.height + 4, (t.height + 4) / 2, b.color);
      t.setPosition(-t.width - 5, 2);
      sl.badge.add([g, t]);
    }
  }

  highlight(c: Category | null) {
    for (const sl of this.slots.values()) {
      const on = sl.c === c;
      if (sl.state.highlight !== on) {
        sl.state.highlight = on;
        this.drawSlot(sl);
        if (on) this.scene.tweens.add({ targets: sl.box, scale: { from: 1, to: 1.03 }, duration: 120, yoyo: true });
      }
    }
  }

  /** 부팅 실패 시 문제 슬롯을 빨갛게 */
  showErrors(cats: Category[]) {
    for (const sl of this.slots.values()) {
      sl.state.error = cats.includes(sl.c);
      this.drawSlot(sl);
      if (sl.state.error) this.scene.tweens.add({ targets: sl.box, x: sl.box.x + 4, duration: 50, yoyo: true, repeat: 5 });
    }
  }

  clearErrors() {
    for (const sl of this.slots.values()) if (sl.state.error) { sl.state.error = false; this.drawSlot(sl); }
  }

  /** 슬롯 등장 연출 */
  pop(c: Category) {
    const sl = this.slots.get(c);
    if (!sl) return;
    this.scene.tweens.add({ targets: sl.box, scale: { from: 0.92, to: 1 }, duration: 180, ease: 'Back.Out' });
  }

  slotAt(x: number, y: number): Category | null {
    for (const sl of this.slots.values()) if (sl.rect.contains(x, y)) return sl.c;
    return null;
  }

  slotCenter(c: Category): { x: number; y: number } {
    const r = this.slots.get(c)!.rect;
    return { x: r.centerX, y: r.centerY };
  }

  contains(x: number, y: number) {
    return this.rect.contains(x, y);
  }

  shake() {
    this.scene.tweens.add({ targets: this.root, x: 5, duration: 45, yoyo: true, repeat: 5, onComplete: () => this.root.setX(0) });
  }
}
