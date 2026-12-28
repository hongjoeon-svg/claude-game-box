import Phaser from 'phaser';
import { COLORS, GAME_H, GAME_W } from '../config';
import { loadProgress } from '../progress/save';
import { loadSettings } from '../settingsStore';
import { engine, loadCalibration } from '../services';
import { setupCamera, text } from '../ui/ui';

export class TitleScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super('Title');
  }

  create(): void {
    setupCamera(this);
    this.leaving = false;
    const cx = GAME_W / 2;

    // 플레이스홀더 회사 건물
    const g = this.add.graphics();
    g.fillStyle(0x2a3348, 1).fillRect(cx - 90, 250, 180, 300);
    g.fillStyle(0xffd23f, 0.85);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) if ((r * 7 + c * 3) % 5) g.fillRect(cx - 72 + c * 38, 270 + r * 44, 26, 28);
    g.fillStyle(0x161b27, 1).fillRect(cx - 24, 500, 48, 50);

    text(this, cx, 140, '칼박자\n직장생활', 48, { lineSpacing: 6 });
    text(this, cx, 220, '원버튼 리듬 오피스', 16, { color: COLORS.sub, bold: false });

    const prompt = text(this, cx, 640, '탭해서 출근 ▶', 24, { color: COLORS.gold });
    this.tweens.add({ targets: prompt, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    text(this, cx, 700, '소리를 켜고 플레이해 주세요', 14, { color: COLORS.sub, bold: false });
    text(this, cx, GAME_H - 40, 'v0.5 · 영업2팀 편', 12, { color: '#5d6884', bold: false });

    this.input.once('pointerdown', () => this.go());
  }

  private go(): void {
    if (this.leaving) return;
    this.leaving = true;
    // 오디오 잠금 해제는 main.ts의 DOM 리스너가 제스처 안에서 이미 호출했다. 여기선 완료만 기다린다.
    void engine.unlock().then(async () => {
      const [cal] = await Promise.all([loadCalibration(), loadProgress(), loadSettings()]);
      this.scene.start(cal ? 'Menu' : 'Calibration', { first: !cal });
    });
  }
}
