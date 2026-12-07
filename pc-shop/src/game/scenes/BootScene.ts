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
    // 영업 중 상태로 시작하면(개발용) 바로 가게, 아니면 아침 화면
    this.scene.start(this.registry.get('session').state.phase === 'open' ? 'shop' : 'office', { mode: 'morning' });
  }
}
