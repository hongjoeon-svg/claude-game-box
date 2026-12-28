import Phaser from 'phaser';
import { COLORS, DEBUG, GAME_H, GAME_W, JANK_MS } from './config';
import { TapInput } from './platform/tapInput';
import { CalibrationScene } from './scenes/CalibrationScene';
import { CutsceneScene } from './scenes/CutsceneScene';
import { DebugScene } from './scenes/DebugScene';
import { EditorScene } from './scenes/EditorScene';
import { MenuScene } from './scenes/MenuScene';
import { ResultScene } from './scenes/ResultScene';
import { RhythmStageScene } from './scenes/RhythmStageScene';
import { SettingsScene } from './scenes/SettingsScene';
import { TitleScene } from './scenes/TitleScene';
import { clock, engine, setTapInput } from './services';
import { RES } from './ui/ui';

// iOS 오디오 잠금 해제: 사용자 제스처 핸들러 안에서 동기적으로 resume 해야 한다.
// Phaser 입력 콜백을 기다리지 않고 DOM에서 직접 처리. (일시정지 중에는 engine이 무시)
for (const type of ['pointerdown', 'touchend', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => void engine.unlock(), { capture: true, passive: true });
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: GAME_W * RES,
  height: GAME_H * RES,
  backgroundColor: COLORS.bgCss,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  audio: { noAudio: true }, // 오디오는 Web Audio를 직접 제어 (src/audio)
  input: { activePointers: 4 },
  render: { antialias: true },
  disableContextMenu: true,
  scene: [TitleScene, MenuScene, CalibrationScene, RhythmStageScene, ResultScene, CutsceneScene, SettingsScene, EditorScene, DebugScene],
});

game.events.once(Phaser.Core.Events.READY, () => {
  setTapInput(new TapInput(game.canvas));
  if (DEBUG) game.scene.start('Debug');
});

// 자동 싱크 테스트(scripts/sync-test.cjs)용 훅
if (DEBUG || new URLSearchParams(location.search).has('test')) {
  (window as unknown as { __ob: Record<string, unknown> }).__ob = { clock, engine };
}

if (JANK_MS > 0) {
  // 프레임 저하 테스트: 매 프레임 메인 스레드를 일부러 막는다
  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    const until = performance.now() + JANK_MS;
    while (performance.now() < until) {
      /* busy */
    }
  });
}
