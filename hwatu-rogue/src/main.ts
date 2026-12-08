import Phaser from 'phaser';
import { DPR, H, W } from './layout';
import { BootScene } from './scenes/BootScene';
import { DebugScene } from './scenes/DebugScene';
import { GameScene } from './scenes/GameScene';
import { ShopScene } from './scenes/ShopScene';
import { TitleScene } from './scenes/TitleScene';
import { CollectionScene } from './scenes/CollectionScene';
import { session } from './game/session';
import './style.css';

// 캔버스는 (390 x H) x DPR 크기로 만들고, 각 씬의 카메라를 DPR 배 확대해서 논리 좌표 390 x H 로 작업.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W * DPR,
  height: H * DPR,
  backgroundColor: '#123d22',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  scene: [BootScene, TitleScene, GameScene, ShopScene, CollectionScene, DebugScene],
});

// 브라우저 콘솔·자동 테스트에서 상태를 볼 수 있게 노출 (게임 동작에는 영향 없음)
Object.assign(window, { __hwatu: game, __hwatuSession: session });
