// 덱 전체 보기 / 카드 고르기 창. filter 에 안 맞는 카드는 흐리게, onPick 이 있으면 탭해서 고름.
import Phaser from 'phaser';
import { getCardDef } from '../core/cards';
import type { CardInstance } from '../core/types';
import { H, W, safeInsets, textStyle } from '../layout';
import { CARD_RATIO } from '../render/CardRenderer';
import { Button } from './Button';
import { CardSprite } from './CardSprite';

export interface DeckViewOptions {
  title: string;
  subtitle?: string;
  deck: readonly CardInstance[];
  filter?: (c: CardInstance) => boolean;
  onPick?: (c: CardInstance) => void;
}

export function showDeckView(scene: Phaser.Scene, opt: DeckViewOptions): Phaser.GameObjects.Container {
  const inset = safeInsets();
  const root = scene.add.container(0, 0).setDepth(1800);
  const close = () => root.destroy();
  root.add(scene.add.rectangle(W / 2, H / 2, W, H, 0x0b1f12, 0.96).setInteractive());

  let y = inset.top + 6;
  root.add(scene.add.text(W / 2, y, opt.title, textStyle(18, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5, 0));
  y += 26;
  const sub = scene.add
    .text(W / 2, y, opt.subtitle ?? `덱 ${opt.deck.length}장`, textStyle(12, '#cde6d0', { align: 'center', wordWrap: { width: W - 40 } }))
    .setOrigin(0.5, 0);
  root.add(sub);
  y += sub.height + 8;

  const sorted = [...opt.deck].sort((a, b) => {
    const da = getCardDef(a.defId);
    const db = getCardDef(b.defId);
    return da.month - db.month || a.defId.localeCompare(b.defId);
  });
  const cols = 8;
  const gap = 4;
  const cw = Math.floor((W - 16 - gap * (cols - 1)) / cols);
  const ch = Math.round(cw * CARD_RATIO);
  const rows = Math.ceil(sorted.length / cols);
  // 화면에 다 안 들어가면 줄 간격을 좁혀서 겹치게
  const avail = H - inset.bottom - 64 - y;
  const rowStep = Math.min(ch + gap, rows > 1 ? (avail - ch) / (rows - 1) : ch);
  sorted.forEach((c, i) => {
    const sp = new CardSprite(scene, c, cw, ch);
    sp.setPosition(8 + (i % cols) * (cw + gap) + cw / 2, y + Math.floor(i / cols) * rowStep + ch / 2);
    const ok = !opt.filter || opt.filter(c);
    if (!ok) sp.setAlpha(0.3);
    if (ok && opt.onPick) {
      sp.setHighlight(0x69f0ae, 2);
      sp.setInteractive({ useHandCursor: true });
      sp.on('pointerup', () => {
        close();
        opt.onPick!(c);
      });
    }
    root.add(sp);
  });

  root.add(new Button(scene, W / 2, H - inset.bottom - 28, W - 40, 44, opt.onPick ? '취소' : '닫기', close));
  return root;
}
