import Phaser from 'phaser';
import { generatePlaceholders, preloadAssets } from '../assets';
import { ZOOM, W, H } from '../config';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    this.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
    preloadAssets(this);
  }

  create() {
    generatePlaceholders(this);
    // 개발 옵션으로 시작하면 타이틀을 건너뜀
    if (this.registry.get('devMode')) this.scene.start('office', { mode: 'morning' });
    else this.scene.start('title');
  }
}
