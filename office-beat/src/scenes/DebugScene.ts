// ?debug 오버레이: 오디오 시계 상태와 마지막 탭 오차를 실시간 표시. 다른 씬 위에 항상 떠 있다.

import Phaser from 'phaser';
import { GAME_W } from '../config';
import { clock, debugInfo, engine } from '../services';
import { setupCamera, text } from '../ui/ui';

export class DebugScene extends Phaser.Scene {
  private info!: Phaser.GameObjects.Text;
  private lamp!: Phaser.GameObjects.Arc;

  constructor() {
    super({ key: 'Debug', active: false });
  }

  create(): void {
    setupCamera(this);
    this.add.rectangle(4, 96, 230, 128, 0x000000, 0.6).setOrigin(0, 0);
    this.info = text(this, 12, 102, '', 11, { origin: [0, 0], align: 'left', bold: false, color: '#9effa8' });
    this.lamp = this.add.circle(GAME_W - 24, 110, 12, 0xffd23f);
  }

  update(): void {
    this.scene.bringToTop();
    clock.sample();
    const c = engine.ctx as AudioContext & { outputLatency?: number };
    const t = clock.now();
    const ms = (v: number | undefined) => (v === undefined ? 'n/a' : `${(v * 1000).toFixed(1)}ms`);
    this.info.setText(
      [
        `fps ${this.game.loop.actualFps.toFixed(0)}  ctx ${c.state}  ${c.sampleRate}Hz`,
        `clock ${clock.mode}`,
        `songTime ${t.toFixed(3)}s`,
        `offset ${ms(clock.offsetSec)}`,
        `latency base ${ms(c.baseLatency)} out ${ms(c.outputLatency)}`,
        `last tap ${debugInfo.lastDeltaMs === null ? '-' : `${debugInfo.lastDeltaMs.toFixed(1)}ms`}`,
        `scene ${debugInfo.scene}  bpm ${debugInfo.bpm}`,
      ].join('\n'),
    );
    // 박자 램프 (오프셋 적용된 곡 시간 기준)
    if (debugInfo.bpm > 0) {
      const phase = ((t * debugInfo.bpm) / 60 % 1 + 1) % 1;
      this.lamp.setAlpha(phase < 0.12 ? 1 : 0.15);
    }
  }
}
