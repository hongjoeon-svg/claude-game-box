// 진입점: 에셋 준비 → 저장 데이터 불러오기 → 씬 등록 → 타이틀
import { app } from './core/app';
import { preloadAssets, queueWarm, warmSprites } from './assets/assets';
import { sfx } from './audio/sfx';
import { game } from './game/state';
import { sheetDef, STICKERS } from './data/stickers';
import { TitleScene } from './scenes/title';
import { ShopScene } from './scenes/shop';
import { StoreScene } from './scenes/store';
import { DecorateScene } from './scenes/decorate';
import { ResultScene } from './scenes/result';
import { AlbumScene } from './scenes/album';
import { initStorage } from './save/storage';
import { initNative } from './native';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  await Promise.all([preloadAssets(), initStorage(), initNative()]);
  game.load();
  warmSprites(sheetDef('basic').stickers);
  queueWarm(STICKERS.map((s) => s.id));
  app.onFirstGesture(() => sfx.unlock());
  app.register('title', () => new TitleScene());
  app.register('shop', () => new ShopScene());
  app.register('store', () => new StoreScene());
  app.register('decorate', () => new DecorateScene());
  app.register('result', () => new ResultScene());
  app.register('album', () => new AlbumScene());
  app.init(canvas);
  app.go('title', {}, true);
  // 앱이 백그라운드로 갈 때 저장 (iOS에서 강제 종료 대비)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.save(true);
      sfx.suspend();
    } else sfx.resume();
  });
  if (import.meta.env.DEV) Object.assign(window, { __app: app, __game: game });
}

boot();
