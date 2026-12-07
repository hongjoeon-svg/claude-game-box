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
    this.scene.start('shop');
  }
}
