// 타이틀: 이어하기 / 새 런 / 도감 + 기록 요약.
import Phaser from 'phaser';
import { session } from '../game/session';
import { H, W, safeInsets, setupCamera, textStyle } from '../layout';
import { CARD_RATIO, cardTextureKey } from '../render/CardRenderer';
import { Button } from '../ui/Button';
import { showHelp } from '../ui/Help';
import { flashMessage, showModal } from '../ui/Modal';
import { showSettings } from '../ui/Settings';

const FAN = ['m01_gwang', 'm03_gwang', 'm08_gwang', 'm11_gwang', 'm12_gwang'];

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    setupCamera(this);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    const inset = safeInsets();
    this.add.rectangle(W / 2, H / 2, W, H, 0x123d22);
    this.add.circle(W / 2, H * 0.3, 190, 0x1e5631, 0.6);

    // 오광 부채
    const cw = 78;
    const fanY = inset.top + H * 0.2;
    FAN.forEach((id, i) => {
      const k = i - (FAN.length - 1) / 2;
      const img = this.add
        .image(W / 2 + k * 42, fanY + Math.abs(k) * 10, cardTextureKey(id))
        .setDisplaySize(cw, cw * CARD_RATIO)
        .setAngle(k * 11);
      this.tweens.add({ targets: img, y: img.y - 6, duration: 1400 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    });

    const titleY = fanY + cw * CARD_RATIO * 0.5 + 58;
    this.add
      .text(W / 2, titleY, '화투 로그', textStyle(46, '#ffe082', { fontStyle: 'bold', stroke: '#3e2723', strokeThickness: 8 }))
      .setOrigin(0.5);
    this.add.text(W / 2, titleY + 42, '족보를 모아 점수를 터뜨리는 고스톱 로그라이트', textStyle(13, '#c8e6c9')).setOrigin(0.5);

    // 버튼
    const bw = W - 80;
    let y = titleY + 100;
    if (session.hasSave) {
      new Button(this, W / 2, y, bw, 54, '▶ 이어하기', () => void this.onContinue(), { off: 0x2e7d32, on: 0x2e7d32 });
      y += 64;
    }
    new Button(this, W / 2, y, bw, 54, '🎴 새 런', () => this.onNewRun(), { off: 0xc62828, on: 0xc62828 });
    y += 64;
    const sw = (bw - 16) / 3;
    new Button(this, W / 2 - sw - 8, y, sw, 48, '📚 도감', () => this.scene.start('Collection'));
    new Button(this, W / 2, y, sw, 48, '❓ 도움말', () => showHelp(this));
    new Button(this, W / 2 + sw + 8, y, sw, 48, '⚙️ 설정', () =>
      showSettings(this, [
        {
          label: '🎓 튜토리얼 다시 보기',
          onClick: () => {
            session.profile = { ...session.profile, tutorialSeen: false };
            void session.saveProfile();
            flashMessage(this, '다음 새 런 1판에서 튜토리얼이 나와요', H / 2, '#ffe082');
          },
        },
      ]),
    );
    y += 70;

    // 기록
    const p = session.profile;
    const rec = [
      `최고 기록  ${p.bestRound}판 클리어`,
      `최고 점수  ${p.bestScore.toLocaleString('ko-KR')}점`,
      `런 ${p.runs}회 · 엔딩 ${p.wins}회`,
    ].join('\n');
    this.add.text(W / 2, Math.min(y, H - inset.bottom - 80), rec, textStyle(13, '#a5d6a7', { align: 'center', lineSpacing: 6 })).setOrigin(0.5, 0);
    this.add.text(W / 2, H - inset.bottom - 14, 'v0.5 · 오프라인 · 광고 없음', textStyle(10, '#5f8f6a')).setOrigin(0.5, 1);
  }

  private async onContinue() {
    const where = await session.continueRun();
    if (where === 'round') this.scene.start('Game');
    else if (where === 'shop') this.scene.start('Shop');
    else flashMessage(this, '저장된 런을 불러오지 못했어요', H / 2, '#ffab91');
  }

  private onNewRun() {
    const start = () => {
      session.newRun();
      this.scene.start('Game');
    };
    if (!session.hasSave) return start();
    showModal(this, {
      icon: '⚠️',
      title: '새 런을 시작할까요?',
      body: '진행 중인 런은 사라져요.',
      buttons: [{ label: '취소' }, { label: '새 런 시작', color: 0xc62828, onClick: start }],
    });
  }
}
