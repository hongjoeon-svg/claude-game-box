// 진입점: 에셋 준비 → 씬 등록 → 시작
import { app } from './core/app';
import { preloadAssets } from './assets/assets';
import { sfx } from './audio/sfx';
import { DecorateScene } from './scenes/decorate';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  await preloadAssets();
  app.onFirstGesture(() => sfx.unlock());
  app.register('decorate', () => new DecorateScene());
  app.init(canvas);
  app.go('decorate', {}, true);
  // 디버그/테스트용
  (window as unknown as { __app: typeof app }).__app = app;
}

boot();
