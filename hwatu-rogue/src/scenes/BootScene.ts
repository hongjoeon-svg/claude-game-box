import Phaser from 'phaser';
import { session } from '../game/session';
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
    // 개발용 주소 옵션
    //  ?debug  → 1단계 점수 확인 화면
    //  ?shop   → 돈 $40 들고 상점부터 (상점 테스트용)
    const params = new URLSearchParams(location.search);
    if (params.has('debug')) return this.scene.start('Debug');
    if (params.has('shop')) {
      session.run = { ...session.run, money: 40 };
      return this.scene.start('Shop');
    }
    this.scene.start('Game');
  }
}
