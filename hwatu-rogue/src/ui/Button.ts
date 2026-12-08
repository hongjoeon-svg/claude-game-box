import Phaser from 'phaser';
import { sound } from '../audio/sound';
import { textStyle } from '../layout';

/** 둥근 버튼. toggle 모드면 눌림 상태를 유지 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private _on = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private bw: number,
    private bh: number,
    text: string,
    onClick: (btn: Button) => void,
    private colors = { off: 0x34495e, on: 0xe67e22 },
  ) {
    super(scene, x, y);
    this.bg = scene.add.graphics();
    this.label = scene.add.text(0, 0, text, textStyle(13, '#ffffff', { fontStyle: 'bold', align: 'center' })).setOrigin(0.5);
    this.add([this.bg, this.label]);
    this.setSize(bw, bh);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.setScale(0.95));
    this.on('pointerout', () => this.setScale(1));
    this.on('pointerup', () => {
      this.setScale(1);
      sound.play('click');
      onClick(this);
    });
    this.redraw();
    scene.add.existing(this);
  }


  setOn(on: boolean): this {
    this._on = on;
    this.redraw();
    return this;
  }

  setText(text: string): this {
    this.label.setText(text);
    return this;
  }

  private redraw() {
    this.bg.clear();
    this.bg.fillStyle(this._on ? this.colors.on : this.colors.off, 1);
    this.bg.fillRoundedRect(-this.bw / 2, -this.bh / 2, this.bw, this.bh, 10);
  }
}
