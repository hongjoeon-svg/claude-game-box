// 설정: 난이도 · 음악/효과음 볼륨 · 햅틱 · 시작 카드 · 싱크 보정 · 진행 기록 초기화

import Phaser from 'phaser';
import { ding } from '../audio/synth';
import { COLORS, GAME_W } from '../config';
import { haptics } from '../platform/haptics';
import { safeInsets } from '../platform/safeArea';
import { resetProgress } from '../progress/save';
import { engine } from '../services';
import { DIFFICULTIES, DIFFICULTY_DESC, DIFFICULTY_LABEL, type Settings } from '../settings';
import { settings, updateSettings } from '../settingsStore';
import { button, clickSound, setButtonLabel, setupCamera, text, toast } from '../ui/ui';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create(): void {
    setupCamera(this);
    const cx = GAME_W / 2;
    const top = safeInsets(this.game.canvas).top;
    text(this, cx, top + 56, '설정', 30);

    // 난이도
    let y = top + 120;
    this.label('난이도', y);
    const desc = text(this, cx, y + 76, '', 13, { color: COLORS.sub, bold: false });
    const segs = DIFFICULTIES.map((d, i) =>
      button(this, cx + (i - 1) * 112, y + 38, 104, 44, DIFFICULTY_LABEL[d], () => {
        updateSettings({ difficulty: d });
        paint();
      }, { size: 16 }),
    );
    const paint = () => {
      const cur = settings().difficulty;
      segs.forEach((b, i) => {
        const on = DIFFICULTIES[i] === cur;
        const g = b.list[0] as Phaser.GameObjects.Graphics;
        g.clear();
        g.fillStyle(0x000000, 0.25).fillRoundedRect(-52, -18, 104, 44, 14);
        g.fillStyle(on ? COLORS.accent : COLORS.panel, 1).fillRoundedRect(-52, -22, 104, 44, 14);
      });
      desc.setText(DIFFICULTY_DESC[cur] + ' · 기록에 난이도가 함께 남아요');
    };
    paint();

    // 볼륨
    y += 130;
    this.slider('음악', y, 'music', () => {});
    y += 64;
    this.slider('효과음', y, 'sfx', () => ding(engine.ctx, engine.sfx, engine.ctx.currentTime));

    // 켜기/끄기
    y += 70;
    this.toggle('진동 (햅틱)', y, 'haptics', (on) => on && haptics.impact('medium'));
    y += 60;
    this.toggle('시작 전 안내 카드', y, 'showCard');

    y += 80;
    button(this, cx, y, 300, 50, '싱크 보정 다시 하기', () => void engine.unlock().then(() => this.scene.start('Calibration')), { size: 16 });
    y += 64;
    let armed = false;
    const reset = button(this, cx, y, 300, 46, '진행 기록 초기화', () => {
      if (!armed) {
        armed = true;
        setButtonLabel(reset, '한 번 더 누르면 지워집니다');
        toast(this, '모든 평가·승진 기록이 지워져요 (설정은 그대로)', y - 50, 2200);
        return;
      }
      void resetProgress().then(() => toast(this, '기록을 지웠어요. 신입부터 다시!', y - 50));
      setButtonLabel(reset, '초기화 완료');
    }, { size: 14, fill: 0x5a2f35 });

    button(this, cx, Math.max(y + 80, 740), 200, 52, '돌아가기', () => this.scene.start('Menu'), { size: 17 });
  }

  private label(s: string, y: number): void {
    text(this, 36, y, s, 16, { origin: [0, 0.5] });
  }

  private slider(name: string, y: number, key: 'music' | 'sfx', onRelease: () => void): void {
    this.label(name, y);
    const x0 = 130;
    const w = 170;
    const track = this.add.graphics();
    const knob = this.add.circle(0, y, 13, 0xffffff).setStrokeStyle(3, COLORS.accent);
    const pct = text(this, GAME_W - 30, y, '', 14, { color: COLORS.sub, origin: [1, 0.5] });
    const draw = (v: number) => {
      track.clear();
      track.fillStyle(0x000000, 0.35).fillRoundedRect(x0, y - 4, w, 8, 4);
      track.fillStyle(COLORS.accent, 1).fillRoundedRect(x0, y - 4, Math.max(8, w * v), 8, 4);
      knob.setX(x0 + w * v);
      pct.setText(`${Math.round(v * 100)}%`);
    };
    draw(settings()[key]);
    const zone = this.add.zone(x0 + w / 2, y, w + 40, 44).setInteractive({ useHandCursor: true });
    let dragging = false;
    const set = (p: Phaser.Input.Pointer) => {
      const v = Phaser.Math.Clamp((p.worldX - x0) / w, 0, 1);
      const r = Math.round(v * 20) / 20;
      updateSettings({ [key]: r } as Partial<Settings>);
      draw(r);
    };
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragging = true;
      set(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => dragging && p.isDown && set(p));
    this.input.on('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      if (engine.ctx.state === 'running') onRelease();
    });
  }

  private toggle(name: string, y: number, key: 'haptics' | 'showCard', after?: (on: boolean) => void): void {
    this.label(name, y);
    const g = this.add.graphics();
    const knob = this.add.circle(0, y, 13, 0xffffff);
    const x = GAME_W - 70;
    const draw = () => {
      const on = settings()[key];
      g.clear();
      g.fillStyle(on ? 0x3a8a6a : 0x4a5370, 1).fillRoundedRect(x - 28, y - 16, 56, 32, 16);
      knob.setX(on ? x + 12 : x - 12);
    };
    draw();
    this.add
      .zone(x, y, 90, 44)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', () => {
        const on = !settings()[key];
        updateSettings({ [key]: on } as Partial<Settings>);
        clickSound(on);
        draw();
        after?.(on);
      });
  }
}
