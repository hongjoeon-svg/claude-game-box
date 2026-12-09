import Phaser from 'phaser';
import { COLORS, GAME_W } from '../config';
import { safeInsets } from '../platform/safeArea';
import { CHART_ENTRIES } from '../rhythm/charts';
import { clock, engine } from '../services';
import { button, fmtMs, setupCamera, text } from '../ui/ui';
import type { StageData } from './RhythmStageScene';

/** 메뉴 버튼 배치 (자동 테스트 scripts/sync-test.cjs 도 이 값을 쓴다) */
export const MENU_LAYOUT = { firstY: 196, step: 62, h: 52 };

const FILLS = [0xe8473c, 0xd0613b, 0xb8743a, 0x7d8a3a, 0x3a8a6a, 0x3a6a8a, 0x5a4a8a, 0x6b3a52];

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    setupCamera(this);
    const cx = GAME_W / 2;
    const top = safeInsets(this.game.canvas).top;
    text(this, cx, top + 74, '오늘의 업무', 30);
    text(this, cx, top + 110, '3단계: 스테이지 6종 + 결과 화면', 14, { color: COLORS.sub, bold: false });

    // stages/*.json 이 order 순서대로 나온다
    let y = MENU_LAYOUT.firstY + top;
    let n = 0;
    for (const e of CHART_ENTRIES) {
      if (!e.chart) continue;
      const chart = e.chart;
      const label = `${n + 1}. ${chart.title}`;
      button(this, cx, y, 310, MENU_LAYOUT.h, label, () => this.start('Stage', { chart } satisfies StageData), {
        fill: FILLS[n % FILLS.length],
        size: 18,
      });
      y += MENU_LAYOUT.step;
      n++;
    }
    y += 14;
    button(this, cx - 79, y, 152, 50, '채보 편집', () => this.start('Editor'), { size: 16 });
    button(this, cx + 79, y, 152, 50, '싱크 보정', () => this.start('Calibration'), { size: 16 });
    text(this, cx, y + 46, `현재 보정값 ${fmtMs(clock.offsetSec)} · 블루투스 이어폰이면 보정을 다시`, 12, { color: '#6f7a94', bold: false });
  }

  private start(key: string, data?: object): void {
    void engine.unlock().then(() => this.scene.start(key, data));
  }
}
