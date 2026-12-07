import Phaser from 'phaser';
import { generateCardTextures, preloadCardArt } from '../render/CardRenderer';

/** 카드 이미지 로드 → 없는 카드는 코드로 그려서 텍스처 생성 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    preloadCardArt(this);
  }

  create() {
    generateCardTextures(this);
    this.scene.start('Debug');
  }
}
