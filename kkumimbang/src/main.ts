// 진입점: 에셋 준비 → 씬 등록 → 시작
import { app, type Scene } from './core/app';
import { preloadAssets } from './assets/assets';
import { sfx } from './audio/sfx';
import { DecorateScene } from './scenes/decorate';
import { ResultScene } from './scenes/result';
import { game } from './game/state';

// (2단계 임시) 가게 화면 대신 바로 다음 주문으로
class TempShop implements Scene {
  enter() {
    const o = game.nextOrder();
    app.go('decorate', { order: o, customer: game.customer, ownedSheets: game.data.ownedSheets, ownedCases: game.data.ownedCases, caseId: game.data.lastCase }, true);
  }
  update() {}
  render() {}
}

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  await preloadAssets();
  game.load();
  app.onFirstGesture(() => sfx.unlock());
  app.register('decorate', () => new DecorateScene());
  app.register('result', () => new ResultScene());
  app.register('shop', () => new TempShop());
  app.init(canvas);
  app.go('shop', {}, true);
  (window as unknown as { __app: typeof app; __game: typeof game }).__app = app;
  (window as unknown as { __game: typeof game }).__game = game;
}

boot();
