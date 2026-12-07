// 게임 진입점
import Phaser from 'phaser';
import { ShopSession, loadDefaultCatalog } from '../core';
import { COLOR, H, W, ZOOM } from './config';
import { BootScene } from './scenes/BootScene';
import { ShopScene } from './scenes/ShopScene';

const cat = loadDefaultCatalog();

// URL 옵션 (개발·확인용): ?rep=40&cust=quote_expert&seed=5&money=3000000
const q = new URLSearchParams(location.search);
const session = new ShopSession(cat, {
  reputation: Number(q.get('rep') ?? 0),
  seed: Number(q.get('seed') ?? Math.floor(Math.random() * 100000)),
  ...(q.get('money') ? { money: Number(q.get('money')) } : {}),
});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W * ZOOM,
  height: H * ZOOM,
  backgroundColor: COLOR.bg,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  scene: [BootScene, ShopScene],
  callbacks: {
    preBoot: (g) => {
      g.registry.set('catalog', cat);
      g.registry.set('session', session);
      g.registry.set('forcedArchetype', q.get('cust') ?? undefined);
    },
  },
});

export default game;
