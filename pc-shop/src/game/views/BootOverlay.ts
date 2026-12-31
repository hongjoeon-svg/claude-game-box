// 전원 ON 연출: 성공 / 실패 종류별 애니메이션 → 결과 카드
import Phaser from 'phaser';
import { GRADE_FPS, GRADE_LABEL, formatStorage, type Catalog, type CompatResult, type Visit } from '../../core';
import { COLOR, W } from '../config';
import { BOOT_FAIL_TITLE, targetLabel } from '../format';
import { Button, dimmer, roundRect, text } from '../ui';
import { haptic, sfx } from '../audio';

const MON_W = 300, MON_H = 186;

export class BootOverlay {
  readonly root: Phaser.GameObjects.Container;
  private screen: Phaser.GameObjects.Graphics;
  private screenLayer: Phaser.GameObjects.Container;
  private mx: number;
  private my: number;

  constructor(
    private scene: Phaser.Scene,
    private cat: Catalog,
    private visit: Visit,
    private result: CompatResult,
    top: number,
    private onClose: (ok: boolean) => void,
  ) {
    this.root = scene.add.container(0, 0).setDepth(400);
    this.root.add(dimmer(scene, 0.7));
    this.mx = W / 2;
    this.my = top + 40 + MON_H / 2;

    // 모니터
    const frame = scene.add.graphics();
    roundRect(frame, this.mx - MON_W / 2 - 10, this.my - MON_H / 2 - 10, MON_W + 20, MON_H + 20, 14, 0x2a2a2e);
    frame.fillStyle(0x2a2a2e, 1).fillRect(this.mx - 14, this.my + MON_H / 2 + 10, 28, 26);
    roundRect(frame, this.mx - 60, this.my + MON_H / 2 + 34, 120, 10, 5, 0x2a2a2e);
    this.screen = scene.add.graphics();
    this.screenLayer = scene.add.container(0, 0);
    const led = scene.add.circle(this.mx + MON_W / 2 - 4, this.my + MON_H / 2 + 3, 3, 0x333333);
    this.root.add([frame, this.screen, this.screenLayer, led]);
    this.paintScreen(0x050506);

    scene.time.delayedCall(250, () => {
      led.setFillStyle(result.ok ? 0x42ff8a : result.bootFail === 'no_power' ? 0x333333 : 0xffa53d);
      this.play();
    });
  }

  private paintScreen(color: number) {
    this.screen.clear();
    this.screen.fillStyle(color, 1).fillRect(this.mx - MON_W / 2, this.my - MON_H / 2, MON_W, MON_H);
  }

  private line(str: string, i: number, color = 0xd8e2ff, size = 12, mono = true) {
    const t = text(this.scene, this.mx - MON_W / 2 + 14, this.my - MON_H / 2 + 12 + i * 18, str, { size, color });
    if (mono) t.setFontFamily('Menlo, Consolas, monospace');
    this.screenLayer.add(t);
    return t;
  }

  private center(str: string, color: number, size = 22) {
    const t = text(this.scene, this.mx, this.my, str, { size, bold: true, color, align: 'center', wrap: MON_W - 20 }).setOrigin(0.5);
    this.screenLayer.add(t);
    return t;
  }

  private play() {
    const s = this.scene;
    const kind = this.result.ok ? 'ok' : this.result.bootFail!;
    const b = this.visit.build;
    switch (kind) {
      case 'ok': {
        this.paintScreen(0x101a33);
        sfx('boot_ok');
        const lines = [
          'YONGSAN BIOS v1.0',
          `CPU  ${b.cpu?.name ?? '-'} ... OK`,
          `RAM  ${b.ram?.capacityGB}GB ${b.ram?.ramType} ... OK`,
          `GPU  ${b.gpu?.name ?? '내장그래픽'} ... OK`,
          `SSD  ${b.ssd ? formatStorage(b.ssd.capacityGB) : '-'} ... OK`,
        ];
        lines.forEach((l, i) => s.time.delayedCall(i * 170, () => this.line(l, i)));
        const barBg = s.add.rectangle(this.mx - 100, this.my + 62, 200, 8, 0x2a3b66).setOrigin(0, 0.5);
        const bar = s.add.rectangle(this.mx - 100, this.my + 62, 0, 8, 0x5fa2ff).setOrigin(0, 0.5);
        this.screenLayer.add([barBg, bar]);
        s.tweens.add({ targets: bar, width: 200, duration: 700, delay: 900 });
        s.time.delayedCall(1750, () => {
          this.screenLayer.removeAll(true);
          this.paintScreen(0x3a6ee8);
          const t = this.center('부팅 성공! 🎉', 0xffffff, 26);
          sfx('unlock');
          haptic('success');
          s.tweens.add({ targets: t, scale: { from: 0.6, to: 1 }, duration: 300, ease: 'Back.Out' });
          this.showCard();
        });
        break;
      }
      case 'no_power': {
        const t = this.center('딸깍…', 0x777777, 20);
        sfx('boot_click');
        s.time.delayedCall(700, () => { t.setText('딸깍… 딸깍…'); sfx('boot_click'); });
        if (this.result.issues.some((i) => i.code === 'PSU_INSUFFICIENT')) {
          s.time.delayedCall(1100, () => {
            this.sparks(this.mx + MON_W / 2 - 20, this.my + MON_H / 2);
            t.setText('펑!').setColor('#ffb347').setFontSize(30);
            sfx('boot_bang');
            haptic('error');
            s.cameras.main.shake(250, 0.006);
          });
        }
        s.time.delayedCall(1800, () => this.showCard());
        break;
      }
      case 'no_post': {
        const t = this.center('삐—', 0xff6b5b, 26);
        sfx('boot_beep');
        s.time.delayedCall(500, () => t.setText('삐— 삐삐'));
        s.time.delayedCall(950, () => t.setText('삐— 삐삐삐'));
        s.tweens.add({ targets: t, alpha: 0.3, yoyo: true, repeat: 4, duration: 180 });
        s.time.delayedCall(1700, () => this.showCard());
        break;
      }
      case 'thermal_shutdown': {
        this.paintScreen(0x101a33);
        this.line('YONGSAN BIOS v1.0', 0);
        const tempTxt = this.line('CPU TEMP  45°C', 2, 0xd8e2ff, 14);
        sfx('boot_heat');
        const temp = { v: 45 };
        s.tweens.add({
          targets: temp, v: 105, duration: 1300, ease: 'Quad.In',
          onUpdate: () => {
            tempTxt.setText(`CPU TEMP  ${Math.round(temp.v)}°C`);
            if (temp.v > 85) tempTxt.setColor('#ff5b4a');
          },
          onComplete: () => {
            this.screenLayer.removeAll(true);
            this.paintScreen(0x050506);
            this.center('🔥 과열로 꺼짐', 0xff7a5c, 20);
            this.showCard();
          },
        });
        break;
      }
      case 'no_boot_device': {
        this.paintScreen(0x000000);
        this.line('No bootable device found.', 1, 0xffffff, 13);
        sfx('boot_nodisk');
        this.line('Insert boot disk and press any key_', 2, 0xffffff, 13);
        s.time.delayedCall(1400, () => this.showCard());
        break;
      }
      case 'wont_fit':
      default: {
        this.center('🔧 조립이 안 돼요', 0xffc04d, 22);
        sfx('clunk');
        s.cameras.main.shake(200, 0.004);
        s.time.delayedCall(900, () => this.showCard());
      }
    }
  }

  private sparks(x: number, y: number) {
    const p = this.scene.add.particles(x, y, 'fx_spark', {
      speed: { min: 60, max: 180 }, angle: { min: 200, max: 340 }, lifespan: 500, scale: { start: 0.25, end: 0 },
      tint: [0xffe066, 0xff9f1c, 0xffffff], quantity: 18, emitting: false,
    });
    this.root.add(p);
    p.explode(24);
  }

  /** 모니터 아래 결과 카드 */
  private showCard() {
    const s = this.scene;
    const ok = this.result.ok;
    const x = 20, w = W - 40;
    const y = this.my + MON_H / 2 + 60;
    const card = s.add.container(0, 0);
    const g = s.add.graphics();
    card.add(g);
    let cy = y + 16;
    const add = (str: string, o: { size?: number; color?: number; bold?: boolean } = {}) => {
      const t = text(s, x + 16, cy, str, { size: o.size ?? 13, color: o.color, bold: o.bold, wrap: w - 32 });
      card.add(t);
      cy += t.height + 6;
      return t;
    };

    if (ok) {
      add('벤치마크 결과', { size: 15, bold: true });
      const pv = this.visit.preview();
      this.visit.request.targets.forEach((t, i) => {
        const r = pv.ratios[i];
        let detail = '';
        if (t.kind === 'game') {
          const gr = pv.perf.games[t.gameId];
          detail = ` → ${GRADE_LABEL[gr.grade]} ${GRADE_FPS[gr.grade]}`;
        }
        add(`${r >= 1 ? '✅' : r >= 0.7 ? '⚠️' : '❌'} ${targetLabel(this.cat, t)}${detail}`, { color: r >= 1 ? COLOR.ok : r >= 0.7 ? 0x9a6a00 : COLOR.bad });
      });
      for (const iss of this.result.issues.filter((i) => i.severity === 'warning')) add('⚠️ ' + iss.message, { size: 12, color: 0x9a6a00 });
    } else {
      add(BOOT_FAIL_TITLE[this.result.bootFail!] ?? '부팅 실패', { size: 16, bold: true, color: COLOR.bad });
      const fatals = this.result.issues.filter((i) => i.severity === 'fatal');
      for (const iss of fatals.slice(0, 4)) add('⛔ ' + iss.message, { size: 13 });
      if (fatals.length > 4) add(`…외 ${fatals.length - 4}개`, { size: 12, color: COLOR.sub });
    }
    cy += 6;
    const btn = new Button(s, W / 2, cy + 24, { w: w - 32, h: 48, label: ok ? '가격 정하기 →' : '다시 조립하기', fill: ok ? COLOR.accent : COLOR.ink }, () => {
      this.root.destroy();
      this.onClose(ok);
    });
    cy += 60;
    roundRect(g, x, y, w, cy - y, 16, 0xffffff);
    card.add(btn);
    this.root.add(card);
    s.tweens.add({ targets: card, alpha: { from: 0, to: 1 }, y: { from: 20, to: 0 }, duration: 220 });
  }
}
