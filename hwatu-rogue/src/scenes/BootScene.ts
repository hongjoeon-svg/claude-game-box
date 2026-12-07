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
    // 주소 끝에 ?debug 를 붙이면 1단계 점수 확인 화면
    this.scene.start(new URLSearchParams(location.search).has('debug') ? 'Debug' : 'Game');
  }
}
