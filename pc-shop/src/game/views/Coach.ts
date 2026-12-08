// 튜토리얼 코치마크: 화면 일부를 밝게 비추고 설명 카드를 띄움. 탭하면 다음 단계
import Phaser from 'phaser';
import type { ShopSession } from '../../core';
import { COLOR, H, W } from '../config';
import { sfx } from '../audio';
import { roundRect, text } from '../ui';

export interface Rect { x: number; y: number; w: number; h: number }

export interface CoachStep {
  /** 비출 영역 (없으면 화면 가운데 카드만) */
  rect?: Rect;
  title?: string;
  text: string;
}

/** 모든 튜토리얼 id (건너뛰기용) */
export const TUTORIAL_IDS = ['welcome', 'talk', 'assembly', 'bootfail', 'pricing', 'result', 'repair', 'settlement', 'wholesale', 'manage', 'morning2'] as const;
export type TutorialId = (typeof TUTORIAL_IDS)[number];

/**
 * 처음 보는 튜토리얼이면 보여주고, 끝나면 onDone. 이미 봤거나 꺼져 있으면 바로 onDone.
 * 튜토리얼 진행 여부는 세이브에 저장됩니다.
 */
export function tutorial(scene: Phaser.Scene, id: TutorialId, steps: CoachStep[] | (() => CoachStep[]), onDone?: () => void) {
  const session = scene.registry.get('session') as ShopSession | undefined;
  if (!session || scene.registry.get('tutorialOff') || !session.markTutorial(id)) { onDone?.(); return; }
  showCoach(scene, typeof steps === 'function' ? steps() : steps, onDone, () => {
    for (const t of TUTORIAL_IDS) session.markTutorial(t);
  });
}

export function showCoach(scene: Phaser.Scene, steps: CoachStep[], onDone?: () => void, onSkipAll?: () => void) {
  const root = scene.add.container(0, 0).setDepth(950);
  let i = 0;
  let ready = false;
  const finish = () => { root.destroy(); onDone?.(); };

  const render = () => {
    root.removeAll(true);
    ready = false;
    scene.time.delayedCall(300, () => { ready = true; });
    const st = steps[i];
    const r = st.rect;
    const pad = 6;
    const dim = scene.add.graphics();
    dim.fillStyle(COLOR.dim, 0.62);
    if (r) {
      const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad;
      dim.fillRect(0, 0, W, y0);
      dim.fillRect(0, y1, W, H - y1);
      dim.fillRect(0, y0, x0, y1 - y0);
      dim.fillRect(x1, y0, W - x1, y1 - y0);
    } else dim.fillRect(0, 0, W, H);
    const zone = scene.add.zone(0, 0, W, H).setOrigin(0).setInteractive();
    root.add([dim, zone]);

    if (r) {
      const hl = scene.add.graphics();
      hl.lineStyle(3, 0xffd34d, 1).strokeRoundedRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 12);
      root.add(hl);
      scene.tweens.add({ targets: hl, alpha: 0.35, yoyo: true, repeat: -1, duration: 600 });
    }

    // 설명 카드
    const cw = W - 48;
    const body = text(scene, 0, 0, st.text, { size: 14, wrap: cw - 36, lineSpacing: 5 });
    const title = st.title ? text(scene, 0, 0, st.title, { size: 16, bold: true, color: COLOR.accentDark }) : undefined;
    const last = i === steps.length - 1;
    const foot = text(scene, 0, 0, last ? '알겠어요! 👍' : `탭해서 계속  ${i + 1}/${steps.length}`, { size: 12, bold: true, color: COLOR.sub }).setOrigin(1, 0);
    const ch = 18 + (title ? title.height + 6 : 0) + body.height + 14 + foot.height + 16;
    let cy: number;
    if (!r) cy = H / 2 - ch / 2;
    else if (r.y + r.h / 2 > H / 2) cy = Math.max(60, r.y - pad - 18 - ch);
    else cy = Math.min(H - ch - 30, r.y + r.h + pad + 18);
    const cx = 24;
    const g = scene.add.graphics();
    roundRect(g, cx, cy + 3, cw, ch, 16, 0x000000, undefined, 1, 0.18);
    roundRect(g, cx, cy, cw, ch, 16, 0xffffff);
    let y = cy + 18;
    const card = scene.add.container(0, 0, [g]);
    if (title) { title.setPosition(cx + 18, y); card.add(title); y += title.height + 6; }
    body.setPosition(cx + 18, y); card.add(body); y += body.height + 14;
    foot.setPosition(cx + cw - 18, y); card.add(foot);
    root.add(card);
    scene.tweens.add({ targets: card, alpha: { from: 0, to: 1 }, y: { from: 10, to: 0 }, duration: 200 });

    if (onSkipAll && i === 0) {
      const skip = text(scene, cx + 18, y, '튜토리얼 건너뛰기', { size: 12, color: COLOR.sub });
      const line = scene.add.rectangle(cx + 18, y + skip.height, skip.width, 1, COLOR.sub).setOrigin(0);
      skip.setInteractive({ useHandCursor: true }).on('pointerup', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        onSkipAll();
        finish();
      });
      card.add([skip, line]);
    }

    // 가리키는 손가락
    if (r) {
      const above = cy > r.y;
      const hand = text(scene, r.x + r.w / 2, above ? r.y + r.h + pad + 2 : r.y - pad - 30, above ? '👆' : '👇', { size: 26 }).setOrigin(0.5, 0);
      root.add(hand);
      scene.tweens.add({ targets: hand, y: hand.y + (above ? 6 : -6), yoyo: true, repeat: -1, duration: 450, ease: 'Sine.InOut' });
    }

    zone.on('pointerup', () => {
      if (!ready) return;
      sfx('pop');
      i++;
      if (i >= steps.length) finish();
      else render();
    });
  };
  sfx('toast');
  render();
  return root;
}
