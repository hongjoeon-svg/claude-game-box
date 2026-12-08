// 게임 진입점
import Phaser from 'phaser';
import { ShopSession, isPartUnlocked, loadDefaultCatalog, mergeInto, starterInventory, type Inventory } from '../core';
import { COLOR, H, W, ZOOM } from './config';
import { BootScene } from './scenes/BootScene';
import { ShopScene } from './scenes/ShopScene';
import { OfficeScene } from './scenes/OfficeScene';

const cat = loadDefaultCatalog();

// URL 옵션 (개발·확인용): ?rep=40&cust=quote_expert&seed=5&money=3000000&stock=full
const q = new URLSearchParams(location.search);
const reputation = Number(q.get('rep') ?? 0);
const pending: Inventory = starterInventory(cat);
if (q.get('stock') === 'full') {
  // 해금된 부품을 10개씩 채워서 시작 (높은 평판 테스트용)
  const extra: Inventory = {};
  for (const p of cat.parts) if (isPartUnlocked(p, reputation)) extra[p.id] = 10;
  mergeInto(pending, extra);
}
const session = new ShopSession(cat, {
  reputation,
  seed: Number(q.get('seed') ?? Math.floor(Math.random() * 100000)),
  pending,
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
  scene: [BootScene, OfficeScene, ShopScene],
  callbacks: {
    preBoot: (g) => {
      g.registry.set('catalog', cat);
      g.registry.set('session', session);
      g.registry.set('forcedArchetype', q.get('cust') ?? undefined);
    },
  },
});

export default game;
