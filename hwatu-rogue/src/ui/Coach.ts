// 튜토리얼 안내: 화면을 어둡게 하고 한 영역만 밝게 비춘 뒤 설명. 탭하면 다음 단계.
import Phaser from 'phaser';
import { sound } from '../audio/sound';
import { H, W, safeInsets, textStyle } from '../layout';

export interface CoachStep {
  /** 밝게 비출 영역 (없으면 화면 가운데 설명만) */
  rect?: { x: number; y: number; w: number; h: number };
  title: string;
  text: string;
}

export function showCoach(scene: Phaser.Scene, steps: CoachStep[], onDone: () => void) {
  const root = scene.add.container(0, 0).setDepth(2500);
  let i = 0;

  const render = () => {
    root.removeAll(true);
    const step = steps[i];
    const dim = 0x000000;
    const a = 0.72;
    const r = step.rect;
    if (r) {
      // 비출 영역 둘레 4칸만 어둡게
      root.add([
        scene.add.rectangle(W / 2, r.y / 2, W, r.y, dim, a),
        scene.add.rectangle(W / 2, (r.y + r.h + H) / 2, W, H - r.y - r.h, dim, a),
        scene.add.rectangle(r.x / 2, r.y + r.h / 2, r.x, r.h, dim, a),
        scene.add.rectangle((r.x + r.w + W) / 2, r.y + r.h / 2, W - r.x - r.w, r.h, dim, a),
      ]);
      const outline = scene.add.graphics();
      outline.lineStyle(3, 0xffd54f).strokeRoundedRect(r.x, r.y, r.w, r.h, 10);
      root.add(outline);
      scene.tweens.add({ targets: outline, alpha: { from: 1, to: 0.35 }, duration: 600, yoyo: true, repeat: -1 });
    } else {
      root.add(scene.add.rectangle(W / 2, H / 2, W, H, dim, a));
    }

    // 설명 상자: 비춘 영역과 겹치지 않는 쪽 (위 또는 아래)
    const bw = W - 40;
    const body = scene.add
      .text(W / 2, 0, step.text, textStyle(14, '#eceff1', { align: 'center', wordWrap: { width: bw - 32 }, lineSpacing: 5 }))
      .setOrigin(0.5, 0);
    const bh = body.height + 92;
    let by: number;
    if (!r) by = H / 2 - bh / 2;
    else if (r.y + r.h / 2 > H / 2) by = Math.max(20, r.y - bh - 16);
    else by = Math.min(H - bh - 20, r.y + r.h + 16);
    const box = scene.add.graphics();
    box.fillStyle(0x263238).fillRoundedRect(20, by, bw, bh, 14);
    box.lineStyle(2, 0xffd54f, 0.8).strokeRoundedRect(20, by, bw, bh, 14);
    const title = scene.add.text(W / 2, by + 14, step.title, textStyle(17, '#ffe082', { fontStyle: 'bold' })).setOrigin(0.5, 0);
    body.y = by + 44;
    const hint = scene.add
      .text(W / 2, by + bh - 14, i < steps.length - 1 ? `탭해서 계속 (${i + 1}/${steps.length})` : '탭해서 시작!', textStyle(11, '#90a4ae'))
      .setOrigin(0.5, 1);
    root.add([box, title, body, hint]);

    // 건너뛰기
    const skip = scene.add.text(W - 16, safeInsets().top + 6, '건너뛰기 ✕', textStyle(12, '#b0bec5', { backgroundColor: '#00000099', padding: { x: 8, y: 5 } }));
    skip.setOrigin(1, 0).setInteractive({ useHandCursor: true });
    skip.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      finish();
    });
    // 전체 탭 받기 (건너뛰기보다 아래)
    const hit = scene.add.rectangle(W / 2, H / 2, W, H, 0, 0).setInteractive();
    hit.on('pointerup', next);
    root.add([hit, skip]);
  };

  const finish = () => {
    root.destroy();
    onDone();
  };
  const next = () => {
    sound.play('click');
    i++;
    if (i >= steps.length) finish();
    else render();
  };
  render();
  return root;
}
