// 화면에 놓이는 카드 한 장. 앞면/뒷면, 특수 효과 표시, 강조 테두리.
import Phaser from 'phaser';
import type { CardInstance, SpecialId } from '../core/types';
import { textStyle } from '../layout';
import { CARD_BACK_KEY, cardTextureKey } from '../render/CardRenderer';

const SPECIAL_BADGE: Record<SpecialId, { text: string; color: number }> = {
  golden_pi: { text: '金', color: 0xf1c40f },
  wild_gwang: { text: 'W', color: 0x9b59b6 },
  copy: { text: '複', color: 0x16a085 },
};

export class CardSprite extends Phaser.GameObjects.Container {
  readonly card: CardInstance;
  private img: Phaser.GameObjects.Image;
  private outline: Phaser.GameObjects.Graphics;
  private badge?: Phaser.GameObjects.Container;
  private faceUp: boolean;
  cw: number;
  ch: number;

  constructor(scene: Phaser.Scene, card: CardInstance, w: number, h: number, faceUp = true) {
    super(scene, 0, 0);
    this.card = card;
    this.cw = w;
    this.ch = h;
    this.faceUp = faceUp;
    this.img = scene.add.image(0, 0, faceUp ? cardTextureKey(card.defId) : CARD_BACK_KEY);
    this.outline = scene.add.graphics();
    this.add([this.img, this.outline]);
    if (card.special) {
      const b = SPECIAL_BADGE[card.special];
      const bg = scene.add.graphics().fillStyle(b.color).fillCircle(0, 0, 9).lineStyle(1.5, 0xffffff).strokeCircle(0, 0, 9);
      const t = scene.add.text(0, 0, b.text, textStyle(10, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5);
      this.badge = scene.add.container(0, 0, [bg, t]);
      this.add(this.badge);
    }
    this.resize(w, h);
    scene.add.existing(this);
  }

  get uid() {
    return this.card.uid;
  }

  resize(w: number, h: number) {
    this.cw = w;
    this.ch = h;
    this.img.setDisplaySize(w, h);
    this.setSize(w, h);
    this.badge?.setPosition(-w / 2 + 8, -h / 2 + 8).setVisible(this.faceUp);
    return this;
  }

  /** 강조 테두리. null 이면 끔 */
  setHighlight(color: number | null, width = 3) {
    this.outline.clear();
    if (color !== null) {
      const r = Math.max(3, this.cw * 0.08);
      this.outline.lineStyle(width, color).strokeRoundedRect(-this.cw / 2, -this.ch / 2, this.cw, this.ch, r);
    }
    return this;
  }

  /** 뒷면 → 앞면 뒤집기 연출 */
  flipUp(duration = 220): Promise<void> {
    return new Promise((resolve) => {
      if (this.faceUp) return resolve();
      const sx = this.scaleX;
      this.scene.tweens.add({
        targets: this,
        scaleX: 0,
        duration: duration / 2,
        ease: 'Quad.In',
        onComplete: () => {
          this.faceUp = true;
          this.img.setTexture(cardTextureKey(this.card.defId));
          this.img.setDisplaySize(this.cw, this.ch);
          this.badge?.setVisible(true);
          this.scene.tweens.add({ targets: this, scaleX: sx, duration: duration / 2, ease: 'Quad.Out', onComplete: () => resolve() });
        },
      });
    });
  }
}
