// 타이틀: 이어하기 / 새로 시작
import Phaser from 'phaser';
import { formatWon, levelDef, type SaveManager, type SessionState, type ShopSession } from '../../core';
import { COLOR, H, W, ZOOM, measureSafeArea } from '../config';
import { customerImage, partIcon } from '../assets';
import { Button, dimmer, roundRect, text } from '../ui';
import { audio } from '../audio';
import { settingsButton } from '../views/SettingsPanel';

/** 저장된 상태에 맞는 화면으로 */
export function resumeScene(scene: Phaser.Scene, s: ShopSession) {
  const st = s.state;
  if (st.phase === 'open') scene.scene.start('shop');
  else if (st.day === 0) scene.scene.start('office', { mode: 'morning' });
  else scene.scene.start('office', { mode: 'wholesale' });
}

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    this.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
    const safe = measureSafeArea(this.game.canvas);
    const saved = this.registry.get('saved') as { state: SessionState; savedAt: number } | null;
    const saves = this.registry.get('saves') as SaveManager;
    const makeSession = this.registry.get('newSession') as () => ShopSession;
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__title = this;

    // 배경
    const g = this.add.graphics();
    g.fillStyle(COLOR.wall, 1).fillRect(0, 0, W, H);
    g.fillStyle(0xe3d4bb, 1);
    for (let x = 0; x < W; x += 26) g.fillRect(x, 0, 13, H * 0.62);
    g.fillStyle(COLOR.floor, 1).fillRect(0, H * 0.62, W, H);
    const top = safe.top + 90;
    roundRect(g, 40, top, W - 80, 120, 22, 0x2b2a28);
    text(this, W / 2, top + 26, '용산', { size: 22, bold: true, color: 0xffd34d }).setOrigin(0.5, 0);
    text(this, W / 2, top + 54, '조립왕', { size: 40, bold: true, color: 0xffd34d }).setOrigin(0.5, 0);
    text(this, W / 2, top + 140, '손님 견적에 딱 맞춰 PC를 조립해 파는 가게', { size: 14, color: COLOR.sub }).setOrigin(0.5, 0);

    // 장식: 부품들과 손님
    const icons = ['part_cpu', 'part_gpu', 'part_ram', 'part_ssd', 'part_psu'];
    icons.forEach((k, i) => {
      const ic = partIcon(this, 70 + i * 62, top + 210, k, 'black', 40);
      this.tweens.add({ targets: ic, y: ic.y - 8, yoyo: true, repeat: -1, duration: 900 + i * 120, ease: 'Sine.InOut' });
    });
    customerImage(this, W / 2, H * 0.62 + 10, 'cust_student', 170);

    const by = H - safe.bottom - 150;
    const go = (s: ShopSession) => {
      this.registry.set('session', s);
      this.cameras.main.fadeOut(220, 243, 235, 221);
      this.cameras.main.once('camerafadeoutcomplete', () => resumeScene(this, s));
    };
    if (saved) {
      const st = saved.state;
      const info = st.day === 0 ? '개업 준비 중'
        : `${st.day}일차 · ${levelDef(st.shopLevel).name} · 💰 ${formatWon(st.money)} · ⭐ ${st.reputation}`;
      const card = this.add.graphics();
      roundRect(card, 24, by - 58, W - 48, 40, 14, 0xffffff, COLOR.panelLine, 1, 0.95);
      text(this, W / 2, by - 38, info, { size: 13, bold: true }).setOrigin(0.5);
      new Button(this, W / 2, by + 10, { w: W - 48, h: 56, label: '▶ 이어하기', size: 18 }, () => {
        const s = makeSession();
        s.state = saved.state;
        go(s);
      });
      new Button(this, W / 2, by + 78, { w: W - 48, h: 46, label: '새로 시작', fill: 0xece6da, color: COLOR.ink, size: 15 }, () => {
        this.confirmNew(() => { void saves.clear(); go(makeSession()); });
      });
    } else {
      new Button(this, W / 2, by + 40, { w: W - 48, h: 60, label: '🔑 가게 열기', size: 19 }, () => go(makeSession()));
    }
    settingsButton(this, W - 34, safe.top + 30);
    audio.playBgm('title');
    this.cameras.main.fadeIn(300, 243, 235, 221);
  }

  private confirmNew(onYes: () => void) {
    const root = this.add.container(0, 0).setDepth(600);
    const dim = dimmer(this, 0.5);
    dim.on('pointerup', () => root.destroy());
    const g = this.add.graphics();
    roundRect(g, 30, H / 2 - 100, W - 60, 200, 18, 0xffffff);
    root.add([dim, g,
      text(this, W / 2, H / 2 - 76, '처음부터 다시 할까요?', { size: 18, bold: true }).setOrigin(0.5, 0),
      text(this, W / 2, H / 2 - 42, '지금까지 저장된 가게가 사라져요', { size: 13, color: COLOR.bad }).setOrigin(0.5, 0),
      new Button(this, W / 2 - 66, H / 2 + 50, { w: 118, h: 48, label: '취소', fill: 0xece6da, color: COLOR.ink, size: 14 }, () => root.destroy()),
      new Button(this, W / 2 + 66, H / 2 + 50, { w: 118, h: 48, label: '새로 시작', fill: COLOR.bad, size: 14 }, () => { root.destroy(); onYes(); }),
    ]);
  }
}
