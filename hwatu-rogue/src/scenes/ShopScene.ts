// 상점 (3단계) + 다음 보스 미리 보기·저장 (4단계). 판 클리어 후 돈으로 부적 / 특수 패 / 족보 강화권을 사고, 카드를 뺌.
import Phaser from 'phaser';
import { sound } from '../audio/sound';
import { showHelp } from '../ui/Help';
import { showSettings } from '../ui/Settings';
import { targetForRound, YAKU_LEVEL_BONUS } from '../core/balance';
import { getCardDef } from '../core/cards';
import { RARITY_LABEL, RELICS, type RelicId } from '../core/relics';
import { noteRelic } from '../core/profile';
import { bossDef, bossForRound, isFinalRound, RELIC_SLOTS } from '../core/run';
import {
  buyItem,
  cannotBuy,
  cannotRemove,
  ENHANCE_INFO,
  enhanceTargets,
  moveRelic,
  openShop,
  removeCard,
  removePrice,
  rerollShop,
  sellPrice,
  sellRelic,
  type ShopItem,
  type ShopState,
} from '../core/shop';
import { YAKU_NAMES } from '../core/yaku';
import { session } from '../game/session';
import { H, W, safeInsets, setupCamera, textStyle } from '../layout';
import { Button } from '../ui/Button';
import { showDeckView } from '../ui/DeckView';
import { flashMessage, showModal } from '../ui/Modal';
import { RelicBar } from '../ui/RelicBar';

const PAD = 12;
const RARITY_COLOR = { common: 0x90a4ae, uncommon: 0x4fc3f7, rare: 0xffb300 } as const;

export class ShopScene extends Phaser.Scene {
  private shop!: ShopState;
  private moneyText!: Phaser.GameObjects.Text;
  private relicBar!: RelicBar;
  private relicCount!: Phaser.GameObjects.Text;
  private itemLayer!: Phaser.GameObjects.Container;
  private rerollBtn!: Button;
  private removeBtn!: Button;
  private itemsY = 0;
  private itemH = 0;

  constructor() {
    super('Shop');
  }

  create() {
    setupCamera(this);
    this.cameras.main.fadeIn(220, 0, 0, 0);
    const inset = safeInsets();
    // 이어하기로 불러온 상점이면 그대로, 아니면 새로 진열
    const resumed = session.resumeShop;
    session.resumeShop = null;
    if (resumed) this.shop = resumed;
    else {
      const opened = openShop(session.run);
      session.run = opened.run;
      this.shop = opened.shop;
    }
    void session.saveShop(this.shop);

    this.add.rectangle(W / 2, H / 2, W, H, 0x3e2723);
    let y = inset.top + 4;

    // 머리
    this.add.text(PAD, y + 16, '🏮 상점', textStyle(22, '#ffe0b2', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.moneyText = this.add.text(W - PAD, y + 16, '', textStyle(26, '#ffd54f', { fontStyle: 'bold' })).setOrigin(1, 0.5);
    new Button(this, PAD + 130, y + 16, 40, 32, '☰', () =>
      showModal(this, {
        icon: '⏸',
        title: '일시정지',
        body: '상점 상태는 자동 저장돼요.\n타이틀의 「이어하기」로 돌아올 수 있어요.',
        buttons: [
          { label: '📖 도움말', onClick: () => void this.time.delayedCall(10, () => showHelp(this)) },
          { label: '⚙️ 설정', onClick: () => void this.time.delayedCall(10, () => showSettings(this)) },
          { label: '계속하기', color: 0x2e7d32 },
          { label: '타이틀로', color: 0x6d4c41, onClick: () => void this.scene.start('Title') },
        ],
      }),
    );
    y += 38;
    const run = session.run;
    this.add
      .text(PAD, y, `다음: ${run.roundIndex + 1}판 · 목표 ${targetForRound(run.roundIndex).toLocaleString('ko-KR')}점`, textStyle(13, '#d7ccc8'))
      .setOrigin(0, 0.5);
    // 다음 판이 보스판이면 미리 보여줌 (탭하면 설명)
    const nextBoss = bossForRound(run, run.roundIndex);
    if (nextBoss) {
      const b = bossDef(nextBoss);
      const label = isFinalRound(run.roundIndex) ? '최종 보스' : '보스';
      const t = this.add
        .text(W - PAD, y, `${b.icon} ${label}: ${b.name} ⓘ`, textStyle(13, '#ff8a80', { fontStyle: 'bold' }))
        .setOrigin(1, 0.5)
        .setInteractive({ useHandCursor: true });
      t.on('pointerup', () =>
        showModal(this, { icon: b.icon, title: `${label} · ${b.name}`, subtitle: `${run.roundIndex + 1}판`, body: b.description, buttons: [{ label: '닫기' }] }),
      );
    }
    y += 22;

    // 내 부적
    this.relicCount = this.add.text(PAD, y, '', textStyle(12, '#bcaaa4', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.add.text(W - PAD, y, '탭: 설명 · 팔기 · 순서', textStyle(11, '#8d6e63')).setOrigin(1, 0.5);
    y += 28;
    this.relicBar = new RelicBar(this, 0, y, 42, (id) => this.onRelicTap(id));
    this.relicBar.x = (W - this.relicBar.barWidth) / 2;
    y += 34;

    // 상품 목록
    this.add.text(PAD, y, '진열대', textStyle(12, '#bcaaa4', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    y += 14;
    const bottomH = 44 + 10 + 52;
    const avail = H - inset.bottom - bottomH - 12 - y;
    this.itemH = Math.min(78, Math.floor((avail - 4 * 6) / 5));
    this.itemsY = y;
    this.itemLayer = this.add.container(0, 0);
    y += 5 * (this.itemH + 6) + 6;

    // 서비스 버튼
    const bw = (W - PAD * 2 - 16) / 3;
    const by = H - inset.bottom - 52 - 10 - 22;
    this.rerollBtn = new Button(this, PAD + bw / 2, by, bw, 44, '', () => this.onReroll());
    this.removeBtn = new Button(this, PAD + bw * 1.5 + 8, by, bw, 44, '', () => this.onRemove());
    new Button(this, PAD + bw * 2.5 + 16, by, bw, 44, '📜 덱 보기', () =>
      showDeckView(this, { title: '내 덱', deck: session.run.deck }),
    );
    new Button(
      this,
      W / 2,
      H - inset.bottom - 26,
      W - PAD * 2,
      52,
      '다음 판 ▶',
      () => {
        this.cameras.main.fadeOut(180, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
      },
      { off: 0x2e7d32, on: 0x2e7d32 },
    );

    this.refresh();
  }

  private refresh() {
    const run = session.run;
    this.moneyText.setText(`$${run.money}`);
    this.relicCount.setText(`내 부적 ${run.relics.length}/${RELIC_SLOTS}`);
    this.relicBar.setRelics(run.relics);
    this.rerollBtn.setText(`🔄 리롤 $${this.shop.rerollCost}`).setAlpha(run.money >= this.shop.rerollCost ? 1 : 0.45);
    this.removeBtn
      .setText(this.shop.removeUsed ? '🗑 제거 완료' : `🗑 카드 제거\n$${removePrice(run)}`)
      .setAlpha(cannotRemove(run, this.shop) ? 0.45 : 1);
    this.drawItems();
  }

  private itemInfo(item: ShopItem): { icon: string; name: string; tag: string; desc: string; color: number } {
    const run = session.run;
    if (item.kind === 'relic') {
      const r = RELICS[item.relic];
      return { icon: r.icon, name: r.name, tag: `${RARITY_LABEL[r.rarity]} 부적`, desc: r.description, color: RARITY_COLOR[r.rarity] };
    }
    if (item.kind === 'enhance') {
      const e = ENHANCE_INFO[item.special];
      return { icon: e.icon, name: e.name, tag: '특수 패', desc: e.description, color: 0xce93d8 };
    }
    const lv = run.yakuLevels[item.yaku] ?? 1;
    const b = YAKU_LEVEL_BONUS[item.yaku];
    return {
      icon: '📜',
      name: `${YAKU_NAMES[item.yaku]} 강화권`,
      tag: `족보 Lv.${lv} → ${lv + 1}`,
      desc: `${YAKU_NAMES[item.yaku]} 족보 완성 시 칩 +${b.chips}, 배율 +${b.mult} 추가`,
      color: 0xffcc80,
    };
  }

  private drawItems() {
    this.itemLayer.removeAll(true);
    const run = session.run;
    const h = this.itemH;
    this.shop.items.forEach((item, i) => {
      const info = this.itemInfo(item);
      const y = this.itemsY + i * (h + 6);
      const reason = cannotBuy(run, this.shop, i);
      const g = this.add.graphics();
      g.fillStyle(item.sold ? 0x2b1d19 : 0x4e342e).fillRoundedRect(PAD, y, W - PAD * 2, h, 12);
      g.lineStyle(2, info.color, item.sold ? 0.2 : 0.8).strokeRoundedRect(PAD, y, W - PAD * 2, h, 12);
      const icon = this.add.text(PAD + 30, y + h / 2, info.icon, textStyle(30)).setOrigin(0.5);
      const name = this.add.text(PAD + 58, y + 8, info.name, textStyle(15, '#ffffff', { fontStyle: 'bold' }));
      const tag = this.add.text(PAD + 58 + name.width + 6, y + 11, info.tag, textStyle(11, Phaser.Display.Color.IntegerToColor(info.color).rgba));
      const desc = this.add.text(PAD + 58, y + 30, info.desc, textStyle(12, '#d7ccc8', { wordWrap: { width: W - PAD * 2 - 58 - 76 } }));
      const priceBg = this.add.graphics();
      const px = W - PAD - 40;
      const affordable = !reason;
      priceBg.fillStyle(item.sold ? 0x424242 : affordable ? 0xf9a825 : 0x6d4c41).fillRoundedRect(px - 32, y + h / 2 - 18, 64, 36, 10);
      const price = this.add
        .text(px, y + h / 2, item.sold ? '완료' : `$${item.price}`, textStyle(17, affordable || item.sold ? '#3e2723' : '#bcaaa4', { fontStyle: 'bold' }))
        .setOrigin(0.5);
      const hit = this.add.rectangle(W / 2, y + h / 2, W - PAD * 2, h, 0, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => this.onBuy(i));
      const parts = [g, icon, name, tag, desc, priceBg, price, hit];
      if (item.sold) parts.forEach((p) => p !== hit && (p as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(0.45));
      this.itemLayer.add(parts);
    });
  }

  // ───────────────────────── 동작 ─────────────────────────

  private onBuy(index: number) {
    const item = this.shop.items[index];
    if (item.sold) return;
    const reason = cannotBuy(session.run, this.shop, index);
    if (reason) {
      sound.play('error');
      flashMessage(this, reason, H / 2, '#ffab91');
      return;
    }
    const info = this.itemInfo(item);
    if (item.kind === 'enhance') {
      // 효과를 입힐 카드 고르기
      const special = item.special;
      showDeckView(this, {
        title: `${info.icon} ${info.name} — 카드 고르기`,
        subtitle: `${info.desc}\n초록 테두리 카드 중 하나를 탭하세요 ($${item.price})`,
        deck: session.run.deck,
        filter: (c) => enhanceTargets(session.run, special).some((t) => t.uid === c.uid),
        onPick: (c) => {
          this.apply(() => buyItem(session.run, this.shop, index, c.uid));
          sound.play('buy');
          flashMessage(this, `${getCardDef(c.defId).name} → ${info.name}`, H / 2, '#ce93d8');
        },
      });
      return;
    }
    showModal(this, {
      icon: info.icon,
      title: info.name,
      subtitle: info.tag,
      body: info.desc,
      buttons: [
        { label: '취소' },
        {
          label: `구매 $${item.price}`,
          color: 0xf9a825,
          onClick: () => {
            this.apply(() => buyItem(session.run, this.shop, index));
            sound.play('buy');
            this.cameras.main.flash(120, 255, 213, 79);
          },
        },
      ],
    });
  }

  private onReroll() {
    if (session.run.money < this.shop.rerollCost) {
      sound.play('error');
      flashMessage(this, '돈이 부족해요', H / 2, '#ffab91');
      return;
    }
    this.apply(() => rerollShop(session.run, this.shop));
    sound.play('deal');
  }

  private onRemove() {
    const reason = cannotRemove(session.run, this.shop);
    if (reason) {
      sound.play('error');
      flashMessage(this, reason, H / 2, '#ffab91');
      return;
    }
    showDeckView(this, {
      title: '🗑 덱에서 뺄 카드 고르기',
      subtitle: `$${removePrice(session.run)} · 빼면 그 월의 짝이 줄어들어요 (덱 ${session.run.deck.length}장)`,
      deck: session.run.deck,
      onPick: (c) => {
        this.apply(() => removeCard(session.run, this.shop, c.uid));
        flashMessage(this, `${getCardDef(c.defId).name} 제거`, H / 2, '#ffccbc');
      },
    });
  }

  private onRelicTap(id: RelicId) {
    const r = RELICS[id];
    const idx = session.run.relics.indexOf(id);
    const last = session.run.relics.length - 1;
    showModal(this, {
      icon: r.icon,
      title: r.name,
      subtitle: `${RARITY_LABEL[r.rarity]} 부적 · ${idx + 1}번째 (점수 계산은 왼쪽부터)`,
      body: r.description,
      buttons: [
        { label: '◀ 앞으로', disabled: idx === 0, onClick: () => this.apply(() => ({ run: moveRelic(session.run, id, -1) })) },
        { label: '뒤로 ▶', disabled: idx === last, onClick: () => this.apply(() => ({ run: moveRelic(session.run, id, 1) })) },
        { label: '닫기' },
        { label: `팔기 +$${sellPrice(id)}`, color: 0xc62828, onClick: () => {
            this.apply(() => ({ run: sellRelic(session.run, id) }));
            sound.play('sell');
          },
        },
      ],
    });
  }

  private apply(fn: () => { run: typeof session.run; shop?: ShopState }) {
    try {
      const r = fn();
      session.run = r.run;
      if (r.shop) this.shop = r.shop;
      // 산 부적은 도감에 기록
      const before = session.profile;
      for (const id of session.run.relics) session.profile = noteRelic(session.profile, id);
      if (session.profile !== before && session.profile.seenRelics.length !== before.seenRelics.length) void session.saveProfile();
      void session.saveShop(this.shop);
    } catch (e) {
      flashMessage(this, (e as Error).message, H / 2, '#ffab91');
    }
    this.refresh();
  }
}
