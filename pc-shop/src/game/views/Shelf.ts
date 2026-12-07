// 부품 선반: 카테고리 탭 + 가로 스크롤 카드
// 제스처: 좌우로 밀면 스크롤, 위로 끌어올리면 드래그 시작, 짧게 탭하면 상세 보기
import Phaser from 'phaser';
import { CATEGORIES, formatWon, type Category, type Part } from '../../core';
import { COLOR } from '../config';
import { partIcon } from '../assets';
import { SHORT_LABEL, keySpec } from '../format';
import { roundRect, text } from '../ui';

const TAB_H = 32;
const CARD_W = 104;
const CARD_GAP = 8;
const DRAG_THRESHOLD = 9;

export interface ShelfCallbacks {
  onTap(part: Part): void;
  onDragStart(part: Part, pointer: Phaser.Input.Pointer): void;
  onTab(c: Category): void;
}

export class Shelf {
  readonly root: Phaser.GameObjects.Container;
  private tabs = new Map<Category, { bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; x: number; w: number }>();
  private strip: Phaser.GameObjects.Container;
  private cards: { part: Part; x: number; box: Phaser.GameObjects.Container }[] = [];
  private scrollX = 0;
  private maxScroll = 0;
  private velocity = 0;
  private active: Category = 'cpu';
  private filled = new Set<Category>();
  private inUse = new Set<string>();
  private stockOf: (p: Part) => number = () => Infinity;
  private cardH: number;
  private cardsY: number;
  private gesture: { startX: number; startY: number; startScroll: number; card?: Part; mode: 'pending' | 'scroll' | 'drag'; lastX: number; lastT: number } | null = null;

  constructor(private scene: Phaser.Scene, private x: number, private y: number, private w: number, h: number, private cb: ShelfCallbacks) {
    this.root = scene.add.container(0, 0);
    this.cardsY = y + TAB_H + 8;
    this.cardH = h - TAB_H - 8;

    const bg = scene.add.graphics();
    roundRect(bg, x - 4, this.cardsY - 4, w + 8, this.cardH + 8, 14, 0xe4d7c2);
    this.root.add(bg);

    // 탭
    const tabW = (w - (CATEGORIES.length - 1) * 4) / CATEGORIES.length;
    CATEGORIES.forEach((c, i) => {
      const tx = x + i * (tabW + 4);
      const g = scene.add.graphics();
      const label = text(scene, tx + tabW / 2, y + TAB_H / 2, SHORT_LABEL[c], { size: 12, bold: true, align: 'center' }).setOrigin(0.5);
      const zone = scene.add.zone(tx, y, tabW, TAB_H).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => { this.setCategory(c); cb.onTab(c); });
      this.root.add([g, label, zone]);
      this.tabs.set(c, { bg: g, label, x: tx, w: tabW });
    });

    // 카드 줄 (마스크로 영역 밖은 숨김)
    this.strip = scene.add.container(0, 0);
    this.root.add(this.strip);
    const maskG = scene.make.graphics({}, false);
    maskG.fillStyle(0xffffff).fillRect(x - 4, this.cardsY - 4, w + 8, this.cardH + 8);
    this.strip.setMask(maskG.createGeometryMask());

    // 제스처를 받는 투명 영역
    const hit = scene.add.zone(x - 4, this.cardsY - 4, w + 8, this.cardH + 8).setOrigin(0).setInteractive();
    this.root.add(hit);
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    scene.input.on('pointermove', this.handleMove);
    scene.input.on('pointerup', this.handleUp);
    scene.events.on('update', this.handleTick);
  }

  private handleMove = (p: Phaser.Input.Pointer) => this.onMove(p);
  private handleUp = () => this.onUp();
  private handleTick = (_t: number, dt: number) => this.tick(dt);

  /** 화면 전환 시 전역 리스너 해제 */
  destroy() {
    this.scene.input.off('pointermove', this.handleMove);
    this.scene.input.off('pointerup', this.handleUp);
    this.scene.events.off('update', this.handleTick);
    this.root.destroy();
  }

  setCategory(c: Category) {
    this.active = c;
    this.drawTabs();
  }

  get category() { return this.active; }

  /** parts: 현재 탭에 보여줄 부품, filled: 담긴 카테고리, inUse: 조립대에 올라간 부품 id */
  setParts(parts: Part[], filled: Set<Category>, inUse: Set<string>, resetScroll = true, stockOf?: (p: Part) => number) {
    this.filled = filled;
    this.inUse = inUse;
    if (stockOf) this.stockOf = stockOf;
    this.drawTabs();
    this.strip.removeAll(true);
    this.cards = [];
    parts.forEach((p, i) => {
      const cx = this.x + i * (CARD_W + CARD_GAP);
      const box = this.makeCard(p);
      box.setPosition(cx, this.cardsY);
      this.strip.add(box);
      this.cards.push({ part: p, x: cx, box });
    });
    if (!parts.length) {
      this.strip.add(text(this.scene, this.x + this.w / 2, this.cardsY + this.cardH / 2, '해금된 부품이 없어요', { size: 13, color: COLOR.sub }).setOrigin(0.5));
    }
    this.maxScroll = Math.max(0, parts.length * (CARD_W + CARD_GAP) - CARD_GAP - this.w);
    if (resetScroll) this.scrollX = 0;
    this.scrollX = Math.min(this.scrollX, this.maxScroll);
    this.applyScroll();
  }

  private makeCard(p: Part) {
    const s = this.scene;
    const h = this.cardH;
    const used = this.inUse.has(p.id);
    const stock = this.stockOf(p);
    const out = stock < 1 && !used;
    const g = s.add.graphics();
    roundRect(g, 0, 2, CARD_W, h, 12, 0x000000, undefined, 1, 0.08);
    roundRect(g, 0, 0, CARD_W, h, 12, 0xffffff, used ? COLOR.accent : COLOR.panelLine, used ? 2.5 : 1);
    const icon = partIcon(s, CARD_W / 2, 30, p.icon, p.color, 42);
    const name = text(s, 7, 54, p.name.replace(/^\S+\s/, ''), { size: 11, bold: true, wrap: CARD_W - 12 });
    const spec = text(s, 7, h - 34, keySpec(p), { size: 9.5, color: COLOR.sub, wrap: CARD_W - 10 });
    const price = text(s, 7, h - 18, formatWon(p.msrp), { size: 11.5, bold: true, color: COLOR.accentDark });
    const items: Phaser.GameObjects.GameObject[] = [g, icon, name, spec, price];
    if (p.rgb) items.push(text(s, CARD_W - 22, 5, '🌈', { size: 11 }));
    if (p.color === 'white') items.push(text(s, 6, 5, '⚪', { size: 10 }));
    if (used) items.push(text(s, CARD_W - 8, h - 18, '장착', { size: 10, bold: true, color: COLOR.accent }).setOrigin(1, 0));
    else if (Number.isFinite(stock)) {
      items.push(text(s, CARD_W - 8, h - 18, out ? '품절' : `재고${stock}`, { size: 10, bold: true, color: out ? COLOR.bad : COLOR.sub }).setOrigin(1, 0));
    }
    if (out) for (const it of [icon, name, spec]) it.setAlpha(0.35);
    const c = s.add.container(0, 0, items);
    c.setSize(CARD_W, h);
    return c;
  }

  private drawTabs() {
    for (const [c, t] of this.tabs) {
      const on = c === this.active;
      t.bg.clear();
      roundRect(t.bg, t.x, this.y, t.w, TAB_H, 9, on ? COLOR.ink : 0xffffff, on ? undefined : COLOR.panelLine);
      t.label.setColor(on ? '#ffffff' : '#2b2a28');
      if (this.filled.has(c)) {
        t.bg.fillStyle(COLOR.ok, 1);
        t.bg.fillCircle(t.x + t.w - 6, this.y + 6, 4);
      }
    }
  }

  private cardAt(px: number): Part | undefined {
    const lx = px + this.scrollX;
    return this.cards.find((c) => lx >= c.x && lx <= c.x + CARD_W)?.part;
  }

  private onDown(p: Phaser.Input.Pointer) {
    this.velocity = 0;
    this.gesture = { startX: p.worldX, startY: p.worldY, startScroll: this.scrollX, card: this.cardAt(p.worldX), mode: 'pending', lastX: p.worldX, lastT: p.time };
  }

  private onMove(p: Phaser.Input.Pointer) {
    const g = this.gesture;
    if (!g || !p.isDown) return;
    const dx = p.worldX - g.startX;
    const dy = p.worldY - g.startY;
    if (g.mode === 'pending') {
      if (Math.abs(dy) > DRAG_THRESHOLD && Math.abs(dy) > Math.abs(dx) && g.card) {
        g.mode = 'drag';
        this.cb.onDragStart(g.card, p);
        this.gesture = null; // 이후는 드래그 매니저가 처리
        return;
      }
      if (Math.abs(dx) > DRAG_THRESHOLD) g.mode = 'scroll';
    }
    if (g.mode === 'scroll') {
      const dt = Math.max(1, p.time - g.lastT);
      this.velocity = ((g.lastX - p.worldX) / dt) * 16;
      g.lastX = p.worldX;
      g.lastT = p.time;
      this.scrollX = Phaser.Math.Clamp(g.startScroll - dx, -30, this.maxScroll + 30);
      this.applyScroll();
    }
  }

  private onUp() {
    const g = this.gesture;
    this.gesture = null;
    if (!g) return;
    if (g.mode === 'pending' && g.card) this.cb.onTap(g.card);
  }

  private tick(dt: number) {
    if (this.gesture) return;
    const k = dt / 16;
    if (Math.abs(this.velocity) > 0.2) {
      this.scrollX += this.velocity * k;
      this.velocity *= Math.pow(0.92, k);
    } else this.velocity = 0;
    // 끝에서 튕겨 돌아오기
    if (this.scrollX < 0) { this.scrollX *= Math.pow(0.7, k); this.velocity = 0; if (this.scrollX > -0.5) this.scrollX = 0; }
    if (this.scrollX > this.maxScroll) { this.scrollX = this.maxScroll + (this.scrollX - this.maxScroll) * Math.pow(0.7, k); this.velocity = 0; }
    this.applyScroll();
  }

  private applyScroll() {
    this.strip.x = -this.scrollX;
  }

  /** 카드의 현재 화면 위치 (드래그 취소 시 되돌아갈 곳) */
  cardPosition(partId: string): { x: number; y: number } | null {
    const c = this.cards.find((k) => k.part.id === partId);
    if (!c) return null;
    return { x: c.x - this.scrollX + CARD_W / 2, y: this.cardsY + 30 };
  }

  contains(x: number, y: number) {
    return x >= this.x - 4 && x <= this.x + this.w + 4 && y >= this.y && y <= this.cardsY + this.cardH + 4;
  }
}
