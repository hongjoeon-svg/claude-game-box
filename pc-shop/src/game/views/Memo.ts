// 의뢰서 메모(위쪽) + 실시간 수치 띠(조립대 아래)
import Phaser from 'phaser';
import { SYMPTOM_LABEL, formatWon, type Catalog, type CustomerRequest } from '../../core';
import type { Visit } from '../../core';
import { COLOR } from '../config';
import { customerImage } from '../assets';
import { PREF_LABEL, targetLabel } from '../format';
import { pill, roundRect, text } from '../ui';

export class Memo {
  readonly root: Phaser.GameObjects.Container;
  readonly h: number;

  constructor(scene: Phaser.Scene, cat: Catalog, req: CustomerRequest, x: number, y: number, w: number, onTap: () => void) {
    const arch = cat.archetypesById.get(req.archetypeId)!;
    this.root = scene.add.container(0, 0);
    const items: Phaser.GameObjects.GameObject[] = [];

    const face = customerImage(scene, x + 30, y + 58, arch.icon, 54);
    const title = text(scene, x + 62, y + 9, arch.name, { size: 13, bold: true });
    const budgetStr = arch.budgetMode === 'unlimited' ? '예산 상관없음' : req.repair ? `수리비 ~${formatWon(req.budget)}` : `${req.quantity > 1 ? `${req.quantity}대 · 대당 ` : '예산 '}${formatWon(req.budget)}`;
    const budget = text(scene, x + w - 10, y + 10, budgetStr, { size: 12, bold: true, color: COLOR.accentDark }).setOrigin(1, 0);
    items.push(face, title, budget);

    // 목표·취향 태그 (줄바꿈)
    let px = x + 62, py = y + 32;
    const addPill = (s: string, fill: number) => {
      const p = pill(scene, 0, 0, s, fill);
      if (px + p.width > x + w - 8) { px = x + 62; py += p.height + 4; }
      p.setPosition(px, py);
      px += p.width + 4;
      items.push(p);
    };
    for (const t of req.targets) addPill('🎯 ' + targetLabel(cat, t), 0xffe9a8);
    for (const [k, v] of Object.entries(req.prefs)) if (v) addPill(PREF_LABEL[k], 0xffd9e6);
    if (req.locked) addPill('🔒 GPU·파워만 교체', 0xe3e0da);
    if (req.quote) addPill('📋 견적서 지참', 0xd9ecff);
    if (req.repair) for (const sy of req.repair.symptoms) addPill('🔧 ' + SYMPTOM_LABEL[sy], 0xffd6c9);

    this.h = Math.max(64, py - y + 26);
    const g = scene.add.graphics();
    roundRect(g, x, y + 2, w, this.h, 12, 0x000000, undefined, 1, 0.06);
    roundRect(g, x, y, w, this.h, 12, COLOR.note, COLOR.noteLine, 1.5);
    const more = text(scene, x + w - 10, y + this.h - 16, '대화 다시 보기 ›', { size: 10, color: COLOR.sub }).setOrigin(1, 0);
    const zone = scene.add.zone(x, y, w, this.h).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', onTap);
    this.root.add([g, ...items, more, zone]);
  }
}

export class StatsStrip {
  readonly root: Phaser.GameObjects.Container;
  private g: Phaser.GameObjects.Graphics;
  private power: Phaser.GameObjects.Text;
  private money: Phaser.GameObjects.Text;
  private targets: Phaser.GameObjects.Container;

  constructor(private scene: Phaser.Scene, private cat: Catalog, private x: number, private y: number, private w: number, readonly h: number) {
    this.root = scene.add.container(0, 0);
    this.g = scene.add.graphics();
    this.power = text(scene, x + 10, y + 7, '', { size: 11, bold: true });
    this.money = text(scene, x + w - 10, y + 7, '', { size: 11, bold: true }).setOrigin(1, 0);
    this.targets = scene.add.container(0, 0);
    this.root.add([this.g, this.power, this.money, this.targets]);
  }

  update(v: Visit) {
    const pv = v.preview();
    const g = this.g;
    const { x, y, w, h } = this;
    g.clear();
    roundRect(g, x, y, w, h, 10, 0xffffff, COLOR.panelLine);

    // 전력 막대
    const psu = v.build.psu?.wattage ?? 0;
    const load = psu ? pv.compat.powerDraw / psu : 0;
    const barX = x + 10, barY = y + 27, barW = w * 0.3, barH = 6;
    g.fillStyle(0xeee8dc, 1).fillRoundedRect(barX, barY, barW, barH, 3);
    const col = !psu ? 0xc9c3b8 : load > 1 ? COLOR.bad : load > 0.8 ? COLOR.warn : COLOR.ok;
    g.fillStyle(col, 1).fillRoundedRect(barX, barY, Math.max(4, barW * Math.min(1, psu ? load : 0.02)), barH, 3);
    this.power.setText(`⚡ ${pv.compat.powerDraw}W${psu ? ` / ${psu}W` : ' / 파워 없음'}`);

    // 금액: 적정가(시장가+조립비) vs 예산
    const over = pv.fair > v.request.budget;
    this.money.setText(`적정가 ${formatWon(pv.fair)}`).setColor(over ? '#d4483b' : '#2b2a28');

    // 목표 달성도
    this.targets.removeAll(true);
    let tx = x + w - 10;
    const ratios = pv.ratios;
    for (let i = v.request.targets.length - 1; i >= 0; i--) {
      const r = ratios[i];
      const mark = r >= 1 ? '✓' : `${Math.round(r * 100)}%`;
      const fill = r >= 1 ? 0xd9f2e4 : r >= 0.7 ? 0xfdf0cf : 0xfde0dd;
      const p = pill(this.scene, 0, 0, `${targetLabel(this.cat, v.request.targets[i])} ${mark}`, fill, COLOR.ink, 10);
      tx -= p.width;
      p.setPosition(tx, y + 22);
      tx -= 4;
      this.targets.add(p);
    }
  }
}
