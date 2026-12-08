// 가진 부적을 한 줄로 보여줌. 탭하면 onTap, 점수 연출 중 발동하면 flash.
import Phaser from 'phaser';
import { RELICS, type RelicId } from '../core/relics';
import { RELIC_SLOTS } from '../core/run';
import { textStyle } from '../layout';

const RARITY_COLOR = { common: 0x90a4ae, uncommon: 0x4fc3f7, rare: 0xffb300 } as const;

export class RelicBar extends Phaser.GameObjects.Container {
  private slots: Phaser.GameObjects.Container[] = [];
  private ids: RelicId[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private size: number,
    private onTap: (id: RelicId) => void,
  ) {
    super(scene, x, y);
    scene.add.existing(this);
  }

  /** 가로 폭 (가운데 정렬용) */
  get barWidth() {
    return RELIC_SLOTS * this.size + (RELIC_SLOTS - 1) * 6;
  }

  /** disabled: 보스에게 봉인돼 이번 판에 꺼진 부적 (흐리게 + 🔒) */
  setRelics(ids: readonly RelicId[], disabled: readonly RelicId[] = []) {
    this.ids = [...ids];
    this.slots.forEach((s) => s.destroy());
    this.slots = [];
    const s = this.size;
    for (let i = 0; i < RELIC_SLOTS; i++) {
      const id = this.ids[i];
      const bg = this.scene.add.graphics();
      const slot = this.scene.add.container(i * (s + 6) + s / 2, 0, [bg]);
      if (id) {
        const r = RELICS[id];
        bg.fillStyle(0x263238).fillRoundedRect(-s / 2, -s / 2, s, s, 7);
        bg.lineStyle(2, RARITY_COLOR[r.rarity]).strokeRoundedRect(-s / 2, -s / 2, s, s, 7);
        slot.add(this.scene.add.text(0, 1, r.icon, textStyle(Math.round(s * 0.55))).setOrigin(0.5));
        if (disabled.includes(id)) {
          slot.setAlpha(0.35);
          slot.add(this.scene.add.text(s / 2 - 2, s / 2 - 2, '🔒', textStyle(Math.round(s * 0.4))).setOrigin(0.5));
        }
        slot.setSize(s, s).setInteractive({ useHandCursor: true });
        slot.on('pointerup', () => this.onTap(id));
      } else {
        bg.lineStyle(1.5, 0xffffff, 0.2).strokeRoundedRect(-s / 2, -s / 2, s, s, 7);
      }
      this.add(slot);
      this.slots.push(slot);
    }
    return this;
  }

  /** 점수 계산 중 부적이 발동했을 때 튀는 연출 */
  flash(id: string) {
    const i = this.ids.indexOf(id as RelicId);
    if (i < 0) return;
    const slot = this.slots[i];
    this.scene.tweens.add({ targets: slot, scale: { from: 1.5, to: 1 }, angle: { from: -12, to: 0 }, duration: 260, ease: 'Back.Out' });
  }
}
