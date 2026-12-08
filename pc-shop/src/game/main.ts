// 게임 진입점
import Phaser from 'phaser';
import {
  SaveManager, ShopSession, isPartUnlocked, loadDefaultCatalog, mergeInto, starterInventory, type Inventory,
} from '../core';
import { COLOR, H, W, ZOOM } from './config';
import { debounce, localStorageStore } from './storage';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { ShopScene } from './scenes/ShopScene';
import { OfficeScene } from './scenes/OfficeScene';

const cat = loadDefaultCatalog();

// URL 옵션 (개발·확인용): ?rep=40&cust=quote_expert&seed=5&money=3000000&stock=full&level=2
// 개발 옵션이 하나라도 있으면 새 게임으로 시작하고, 진짜 저장과 섞이지 않게 별도 슬롯에 저장합니다.
const q = new URLSearchParams(location.search);
const DEV_KEYS = ['rep', 'money', 'stock', 'seed', 'cust', 'level', 'new'];
const devMode = DEV_KEYS.some((k) => q.has(k));
const saves = new SaveManager(localStorageStore(), devMode ? 'yongsan.save.dev' : 'yongsan.save.v1');

function freshSession(): ShopSession {
  const reputation = Number(q.get('rep') ?? 0);
  const pending: Inventory = starterInventory(cat);
  if (q.get('stock') === 'full') {
    // 해금된 부품을 10개씩 채워서 시작 (높은 평판 테스트용)
    const extra: Inventory = {};
    for (const p of cat.parts) if (isPartUnlocked(p, reputation)) extra[p.id] = 10;
    mergeInto(pending, extra);
  }
  return new ShopSession(cat, {
    reputation,
    seed: Number(q.get('seed') ?? Math.floor(Math.random() * 100000)),
    pending,
    ...(q.get('money') ? { money: Number(q.get('money')) } : {}),
    ...(q.get('level') ? { shopLevel: Number(q.get('level')) } : {}),
  });
}

async function start() {
  const saved = devMode ? null : await saves.load(cat);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W * ZOOM,
    height: H * ZOOM,
    backgroundColor: COLOR.bg,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [BootScene, TitleScene, OfficeScene, ShopScene],
    callbacks: {
      preBoot: (g) => {
        g.registry.set('catalog', cat);
        g.registry.set('saves', saves);
        g.registry.set('saved', saved);
        g.registry.set('devMode', devMode);
        g.registry.set('forcedArchetype', q.get('cust') ?? undefined);
        g.registry.set('newSession', freshSession);
        if (devMode) g.registry.set('session', freshSession());
      },
    },
  });

  // 세션이 바뀔 때마다 자동 저장 (0.4초 묶음) + 앱이 백그라운드로 갈 때 즉시 저장
  const saveNow = () => {
    const s = game.registry.get('session') as ShopSession | undefined;
    if (s) void saves.save(s.state);
  };
  const saveSoon = debounce(saveNow, 400);
  const attach = () => {
    const s = game.registry.get('session') as ShopSession | undefined;
    if (s && s.onChange !== saveSoon) { s.onChange = saveSoon; saveNow(); }
  };
  game.registry.events.on('setdata', attach);
  game.registry.events.on('changedata', attach);
  game.events.once('ready', attach);
  attach();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  window.addEventListener('pagehide', saveNow);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__game = game;
}

void start();
