import Phaser from 'phaser';
import { COLORS, GAME_W } from '../config';
import { CHART_ENTRIES } from '../rhythm/charts';
import { clock, engine } from '../services';
import { button, fmtMs, setupCamera, text } from '../ui/ui';
import type { StageData } from './StageStampScene';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    setupCamera(this);
    const cx = GAME_W / 2;
    text(this, cx, 110, '오늘의 업무', 32);
    text(this, cx, 152, '2단계: 채보 구조 + 편집 모드', 15, { color: COLORS.sub, bold: false });

    // stages/*.json 이 모두 나온다 (지금은 전부 결재 도장 화면으로 플레이)
    let y = 240;
    for (const e of CHART_ENTRIES) {
      if (!e.chart) continue;
      const chart = e.chart;
      button(this, cx, y, 300, 66, chart.title, () => this.start('StageStamp', { chart } satisfies StageData), {
        fill: y === 240 ? COLORS.accent : 0x6b3a52,
        size: 20,
      });
      y += 82;
    }
    y += 10;
    button(this, cx, y, 300, 58, '채보 편집', () => this.start('Editor'));
    y += 72;
    button(this, cx, y, 300, 58, '오디오 싱크 보정', () => this.start('Calibration'));
    y += 56;
    text(this, cx, y, `현재 보정값 ${fmtMs(clock.offsetSec)}`, 14, { color: COLORS.sub, bold: false });
    text(this, cx, y + 70, '블루투스 이어폰을 쓰거나 기기를 바꾸면\n보정을 다시 해 주세요.', 13, { color: '#6f7a94', bold: false });
  }

  private start(key: string, data?: object): void {
    void engine.unlock().then(() => this.scene.start(key, data));
  }
}
