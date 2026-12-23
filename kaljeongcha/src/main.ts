// =====================================================================
//  칼정차 기관사 — 진입점
//  주소 옵션: ?debug (손맛 튜닝 패널) · ?line=loop|river|airport (바로 그 노선 시작)
// =====================================================================
import './style.css';
import { App } from './app';
import { CONFIG } from './config';
import { LINES } from './data/lines';
import { loadSave } from './game/store';
import { initNative } from './platform/native';

async function boot(): Promise<void> {
  initNative();
  await loadSave();
  const app = new App();
  app.start();
  const q = new URLSearchParams(location.search).get('line');
  const line = LINES.find((l) => l.id === q);
  // 개발 서버에서는 잠긴 노선도 바로 (튜닝용). 배포 빌드에서는 잠금 지킴
  if (line) app.startLine(line.id, import.meta.env.DEV);
  else app.show('title');

  // 콘솔/자동 테스트에서 상태 확인용
  (window as unknown as { __kal: unknown }).__kal = {
    app,
    get session() {
      return app.session;
    },
    get play() {
      return app.session?.play;
    },
  };
  (window as unknown as { CONFIG: typeof CONFIG }).CONFIG = CONFIG;
}

void boot();
