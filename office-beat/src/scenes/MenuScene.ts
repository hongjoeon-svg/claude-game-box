import Phaser from 'phaser';
import { COLORS, GAME_W } from '../config';
import { clock, engine } from '../services';
import { button, fmtMs, setupCamera, text } from '../ui/ui';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    setupCamera(this);
    const cx = GAME_W / 2;
    text(this, cx, 120, '오늘의 업무', 32);
    text(this, cx, 165, '1단계: 리듬 엔진 테스트', 15, { color: COLORS.sub, bold: false });

    button(this, cx, 300, 300, 84, '결재 도장\n(테스트 스테이지)', () => this.start('StageStamp'), {
      fill: COLORS.accent,
      size: 20,
    });
    button(this, cx, 420, 300, 64, '오디오 싱크 보정', () => this.start('Calibration'));

    text(this, cx, 500, `현재 보정값 ${fmtMs(clock.offsetSec)}`, 15, { color: COLORS.sub, bold: false });
    text(
      this,
      cx,
      620,
      '블루투스 이어폰을 쓰거나 기기를 바꾸면\n보정을 다시 해 주세요.',
      14,
      { color: '#6f7a94', bold: false },
    );
  }

  private start(key: string): void {
    void engine.unlock().then(() => this.scene.start(key));
  }
}
