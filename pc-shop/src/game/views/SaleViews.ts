// 판매가 책정 시트 + 흥정 + 판매 결과
import Phaser from 'phaser';
import { ceilTo, formatWon, type Catalog, type SaleResult, type Visit } from '../../core';
import { COLOR, H, W } from '../config';
import { customerImage } from '../assets';
import { Button, bubble, dimmer, roundRect, text } from '../ui';
import { sfx } from '../audio';

const HAGGLE_LINES = ['{price}에 안 될까요?', '에이~ {price}! 콜?', '현금으로 할 테니 {price} 어때요?', '{price}면 바로 살게요'];

export class PriceSheet {
  readonly root: Phaser.GameObjects.Container;
  private price: number;
  private priceText!: Phaser.GameObjects.Text;
  private marginText!: Phaser.GameObjects.Text;
  private warnText!: Phaser.GameObjects.Text;
  private body: Phaser.GameObjects.Container;
  private talk?: Phaser.GameObjects.Container;
  private head: Phaser.GameObjects.Container;
  private top: number;

  constructor(
    private scene: Phaser.Scene,
    private cat: Catalog,
    private visit: Visit,
    bottomInset: number,
    private cb: { onOffer(price: number): void; onBack(): void },
  ) {
    this.root = scene.add.container(0, 0).setDepth(400);
    this.root.add(dimmer(scene, 0.5));
    const sheetH = 400 + bottomInset;
    this.top = H - sheetH;
    const v = visit;
    this.price = Math.min(v.fairPrice, ceilTo(v.request.budget, 10000));

    const arch = cat.archetypesById.get(v.request.archetypeId)!;
    const face = customerImage(scene, 62, this.top - 4, arch.icon, 110);
    this.head = scene.add.container(0, 0, [face]);
    this.root.add(this.head);
    this.say(arch.budgetMode === 'unlimited' ? '얼마예요? 좋은 거면 상관없어요' : '그래서… 얼마예요?');

    this.body = scene.add.container(0, 0);
    const g = scene.add.graphics();
    roundRect(g, 0, this.top, W, sheetH + 20, 22, 0xffffff);
    this.body.add(g);
    this.root.add(this.body);
    this.buildPriceUI();
    scene.tweens.add({ targets: [this.body, this.head], y: { from: 300, to: 0 }, duration: 260, ease: 'Cubic.Out' });
  }

  private say(str: string) {
    this.talk?.destroy();
    this.talk = bubble(this.scene, 120, this.top - 60, str, { maxW: 240, tail: 'left', size: 15 });
    this.head.add(this.talk);
    this.scene.tweens.add({ targets: this.talk, scale: { from: 0.8, to: 1 }, duration: 160, ease: 'Back.Out' });
  }

  private buildPriceUI() {
    const s = this.scene, v = this.visit, b = this.body;
    const top = this.top;
    const row = (y: number, label: string, value: string, color: number = COLOR.ink) => {
      b.add(text(s, 24, y, label, { size: 13, color: COLOR.sub }));
      b.add(text(s, W - 24, y, value, { size: 13, bold: true, color }).setOrigin(1, 0));
    };
    row(top + 22, v.isRepair ? '새로 넣은 부품 원가' : '부품 원가 (도매가)', formatWon(v.unitCost));
    row(top + 44, v.isRepair ? '적정 수리비 (진단·공임 포함)' : '적정가 (시장가 + 조립비)', formatWon(v.fairPrice));
    const arch = this.cat.archetypesById.get(v.request.archetypeId)!;
    row(top + 66, '손님 예산', arch.budgetMode === 'unlimited' ? '상관없음' : `${formatWon(v.request.budget)}${v.request.budgetFlex > 0 ? ` (+${Math.round(v.request.budgetFlex * 100)}% 까지 참음)` : ''}`, COLOR.accentDark);

    const pg = s.add.graphics();
    roundRect(pg, 20, top + 96, W - 40, 92, 16, 0xf6f1e7);
    b.add(pg);
    b.add(text(s, W / 2, top + 106, v.request.quantity > 1 ? `대당 판매가 (×${v.request.quantity}대)` : '판매가', { size: 12, color: COLOR.sub }).setOrigin(0.5, 0));
    this.priceText = text(s, W / 2, top + 124, '', { size: 30, bold: true }).setOrigin(0.5, 0);
    this.marginText = text(s, W / 2, top + 164, '', { size: 12, bold: true }).setOrigin(0.5, 0);
    b.add([this.priceText, this.marginText]);

    const steps: [string, number][] = [['-5만', -50000], ['-1만', -10000], ['+1만', 10000], ['+5만', 50000]];
    const bw = (W - 40 - 3 * 8) / 4;
    steps.forEach(([label, d], i) => {
      b.add(new Button(s, 20 + bw / 2 + i * (bw + 8), top + 220, { w: bw, h: 40, label, fill: 0xece6da, color: COLOR.ink, size: 14 }, () => this.setPrice(this.price + d)));
    });
    const half = (W - 48) / 2;
    b.add(new Button(s, 20 + half / 2, top + 268, { w: half, h: 36, label: v.isRepair ? '적정 수리비로' : '적정가로', fill: 0xe3ecff, color: COLOR.accentDark, size: 13 }, () => this.setPrice(v.fairPrice)));
    b.add(new Button(s, W - 20 - half / 2, top + 268, { w: half, h: 36, label: '예산에 딱 맞추기', fill: 0xe3ecff, color: COLOR.accentDark, size: 13 }, () => this.setPrice(Math.floor(v.request.budget / 10000) * 10000)));
    this.warnText = text(s, W / 2, top + 292, '', { size: 11, color: COLOR.bad, align: 'center' }).setOrigin(0.5, 0);
    b.add(this.warnText);
    b.add(new Button(s, W / 2 + 50, top + 340, { w: W - 140, h: 52, label: '이 가격에 팔기', size: 16 }, () => this.cb.onOffer(this.price)));
    b.add(new Button(s, 58, top + 340, { w: 76, h: 52, label: '← 수정', fill: 0xece6da, color: COLOR.ink, size: 13 }, () => this.cb.onBack()));
    this.setPrice(this.price);
  }

  private setPrice(p: number) {
    const v = this.visit;
    this.price = Math.max(10000, Math.round(p / 10000) * 10000);
    this.priceText.setText(formatWon(this.price));
    const profit = (this.price - v.unitCost) * v.request.quantity;
    const margin = this.price > 0 ? (this.price - v.unitCost) / this.price : 0;
    this.marginText.setText(`이익 ${profit >= 0 ? '+' : ''}${formatWon(profit)} · 마진 ${Math.round(margin * 100)}%`).setColor(profit >= 0 ? '#2f9e6b' : '#d4483b');
    const r = this.price / v.fairPrice;
    this.warnText.setText(
      this.price > v.maxAcceptable ? '예산을 훌쩍 넘어요. 거절당할 수도…'
        : this.price > v.request.budget ? '예산보다 살짝 비싸요'
          : r > 1.15 ? '시장가보다 꽤 비싸요' : '',
    );
    this.scene.tweens.add({ targets: this.priceText, scale: { from: 1.08, to: 1 }, duration: 100 });
  }

  /** 손님 역제안 */
  showCounter(price: number, round: number, onAnswer: (accept: boolean) => void) {
    const s = this.scene;
    this.say(HAGGLE_LINES[round % HAGGLE_LINES.length].replace('{price}', formatWon(price)));
    sfx('pop');
    const layer = s.add.container(0, 0);
    const g = s.add.graphics();
    roundRect(g, 0, this.top + 200, W, 260, 0, 0xffffff);
    layer.add(g);
    const diff = (this.price - price) * this.visit.request.quantity;
    layer.add(text(s, W / 2, this.top + 214, `${formatWon(diff)} 깎아달래요`, { size: 15, bold: true }).setOrigin(0.5, 0));
    layer.add(text(s, W / 2, this.top + 240, '받아주면 기분 좋아하고, 거절하면 살짝 서운해해요', { size: 12, color: COLOR.sub }).setOrigin(0.5, 0));
    const half = (W - 48) / 2;
    layer.add(new Button(s, 20 + half / 2, this.top + 300, { w: half, h: 52, label: '좋아요, 해드릴게요', fill: COLOR.ok, size: 14 }, () => { layer.destroy(); onAnswer(true); }));
    layer.add(new Button(s, W - 20 - half / 2, this.top + 300, { w: half, h: 52, label: '그건 안 돼요', fill: COLOR.bad, size: 14 }, () => { layer.destroy(); onAnswer(false); }));
    this.body.add(layer);
  }
}

/** 판매 결과: 손님 반응, 별점, 정산 */
export function showResult(
  scene: Phaser.Scene, cat: Catalog, visit: Visit, r: SaleResult, totals: { money: number; reputation: number },
  safeTop: number, onNext: () => void, nextLabel = '다음 손님 받기 →',
) {
  const root = scene.add.container(0, 0).setDepth(450);
  root.add(dimmer(scene, 0.78));
  const arch = cat.archetypesById.get(visit.request.archetypeId)!;
  const sold = r.outcome === 'sold';
  const mood = !sold ? '😠' : r.stars >= 4.5 ? '😍' : r.stars >= 3.5 ? '😊' : '😐';

  safeTop += 24;
  const face = customerImage(scene, W / 2, safeTop + 190, arch.icon, 140);
  const emoji = text(scene, W / 2 + 50, safeTop + 64, mood, { size: 34 }).setOrigin(0.5);
  root.add([face, emoji]);
  scene.tweens.add({ targets: emoji, y: emoji.y - 8, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.InOut' });

  const title = {
    sold: visit.isRepair ? '수리 완료!' : '판매 완료!', boot_fail: '부팅 실패', refused_price: '너무 비싸요', refused_perf: '성능이 부족해요',
    refused_unhappy: '구매 거절', invalid_locked: '거래 실패',
  }[r.outcome];
  root.add(text(scene, W / 2, safeTop + 204, title, { size: 22, bold: true, color: sold ? 0xffffff : 0xffb0a8 }).setOrigin(0.5, 0));

  // 별점
  const starY = safeTop + 246;
  const stars: Phaser.GameObjects.Text[] = [];
  for (let i = 0; i < 5; i++) {
    const st = text(scene, W / 2 - 80 + i * 40, starY, '☆', { size: 32, color: 0x8a8378 }).setOrigin(0.5, 0);
    stars.push(st);
    root.add(st);
    const fill = r.stars - i;
    if (fill > 0) {
      scene.time.delayedCall(300 + i * 160, () => {
        st.setText('★').setColor(fill >= 1 ? '#f2b705' : '#f7dc8c');
        sfx('star');
        scene.tweens.add({ targets: st, scale: { from: 1.5, to: 1 }, duration: 200, ease: 'Back.Out' });
      });
    }
  }

  // 별 4.5개 이상이면 꽃가루
  if (sold && r.stars >= 4.5) {
    scene.time.delayedCall(300 + Math.ceil(r.stars) * 160, () => {
      const p = scene.add.particles(W / 2, safeTop + 40, 'fx_confetti', {
        speedX: { min: -160, max: 160 }, speedY: { min: -60, max: 140 }, gravityY: 260, lifespan: 1800,
        rotate: { min: 0, max: 360 }, scale: { min: 0.5, max: 1 }, quantity: 40, emitting: false,
        tint: [0xf2b705, 0x3a6ee8, 0xf28b6e, 0x8ccf8a, 0xb39ddb],
      });
      root.add(p);
      p.explode(46);
    });
  }

  if (r.stars > 0) root.add(text(scene, W / 2, starY + 42, `${r.stars}점`, { size: 12, color: 0xcfc8bb }).setOrigin(0.5, 0));

  // 손님 한마디 (순서대로)
  let by = starY + 64;
  r.feedback.slice(0, 4).forEach((f, i) => {
    const b = bubble(scene, 40, 0, f.text, { maxW: W - 80, tail: 'none', size: 14, fill: f.positive ? 0xe6f6ec : 0xfde8e5, stroke: f.positive ? 0xbfe5cf : 0xf3c6c1 });
    by += b.height + 6;
    b.setPosition(W / 2, by).setAlpha(0);
    root.add(b);
    scene.tweens.add({ targets: b, alpha: 1, x: { from: W / 2 + 20, to: W / 2 }, delay: 1100 + i * 380, duration: 200 });
  });

  // 정산
  const sy = by + 20;
  const g = scene.add.graphics();
  roundRect(g, 24, sy, W - 48, 104, 16, 0xffffff);
  root.add(g);
  const rowT = (y: number, a: string, b: string, color: number = COLOR.ink) => {
    root.add(text(scene, 40, y, a, { size: 14, color: COLOR.sub }));
    root.add(text(scene, W - 40, y, b, { size: 15, bold: true, color }).setOrigin(1, 0));
  };
  rowT(sy + 14, sold ? `매출 (×${visit.request.quantity})` : '매출', formatWon(r.revenue));
  rowT(sy + 42, '이익', `${r.profit >= 0 ? '+' : ''}${formatWon(r.profit)}`, r.profit > 0 ? COLOR.ok : COLOR.sub);
  rowT(sy + 70, '평판', `${r.repDelta >= 0 ? '+' : ''}${r.repDelta}  (현재 ${totals.reputation})`, r.repDelta > 0 ? COLOR.ok : r.repDelta < 0 ? COLOR.bad : COLOR.sub);

  const btn = new Button(scene, W / 2, sy + 140, { w: W - 48, h: 54, label: nextLabel, size: 16 }, () => {
    root.destroy();
    onNext();
  });
  btn.setAlpha(0);
  scene.tweens.add({ targets: btn, alpha: 1, delay: 1600, duration: 200 });
  root.add(btn);
  return root;
}
