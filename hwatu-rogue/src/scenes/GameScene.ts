// 2단계: 한 판 플레이 화면.
// 위에서부터: HUD → 먹은 패(광/열끗/띠/피) → 바닥패(월별 12칸) → 점수 패널(+더미) → 손패(2줄) → 버튼
// 손패를 끌어서 바닥에 놓거나, 탭해서 고른 뒤 한 번 더 탭(또는 짝 카드 탭)하면 냄.
import Phaser from 'phaser';
import { targetForRound } from '../core/balance';
import { getCardDef } from '../core/cards';
import { randomSeed } from '../core/rng';
import {
  createRound,
  finishRound,
  floorMatches,
  isRoundOver,
  playCard,
  scoreRound,
  stopRound,
  type RoundState,
  type TurnEvent,
} from '../core/round';
import { scoreCaptured, type ScoreResult } from '../core/scoring';
import type { CardKind, Month } from '../core/types';
import { H, W, safeInsets, setupCamera, textStyle } from '../layout';
import { CARD_BACK_KEY, CARD_RATIO } from '../render/CardRenderer';
import { Button } from '../ui/Button';
import { CardSprite } from '../ui/CardSprite';

const PAD = 10;
const KIND_ORDER: CardKind[] = ['gwang', 'yeol', 'tti', 'pi'];
const KIND_LABEL: Record<CardKind, string> = { gwang: '광', yeol: '열끗', tti: '띠', pi: '피' };
const COLOR_SELECT = 0xffd54f;
const COLOR_MATCH = 0x69f0ae;

interface Layout {
  hudY: number;
  capY: number;
  capH: number;
  floorY: number;
  slotW: number;
  slotH: number;
  floorW: number;
  floorH: number;
  panelY: number;
  panelH: number;
  handY: number;
  handW: number;
  handH: number;
  handGap: number;
  btnY: number;
  pileX: number;
  pileY: number;
  capCardW: number;
}

export class GameScene extends Phaser.Scene {
  private L!: Layout;
  private state!: RoundState;
  private roundIndex = 0;

  private sprites = new Map<string, CardSprite>();
  /** 화면에 보이는 순서대로의 카드 uid (연출 중에는 상태보다 먼저/늦게 바뀜) */
  private vHand: string[] = [];
  private vFloor: string[] = [];
  private vCaptured: string[] = [];
  private floorSlots = new Map<Month, number>();

  private selected: string | null = null;
  private busy = false;
  private wasDragged = false;

  private hudRound!: Phaser.GameObjects.Text;
  private hudTarget!: Phaser.GameObjects.Text;
  private hudTurns!: Phaser.GameObjects.Text;
  private capLabels = new Map<CardKind, Phaser.GameObjects.Text>();
  private pileImg!: Phaser.GameObjects.Image;
  private pileText!: Phaser.GameObjects.Text;
  private yakuText!: Phaser.GameObjects.Text;
  private chipsText!: Phaser.GameObjects.Text;
  private multText!: Phaser.GameObjects.Text;
  private totalText!: Phaser.GameObjects.Text;
  private progressBar!: Phaser.GameObjects.Graphics;
  private stopBtn!: Button;
  private overlay?: Phaser.GameObjects.Container;

  constructor() {
    super('Game');
  }

  create() {
    setupCamera(this);
    this.input.dragDistanceThreshold = 6;
    this.L = this.computeLayout();
    this.buildStatic();
    this.startRound();
  }

  // ───────────────────────── 레이아웃 ─────────────────────────

  private computeLayout(): Layout {
    const inset = safeInsets();
    const hudY = inset.top;
    const capY = hudY + 34;
    const capH = 70;
    const floorY = capY + capH + 6;
    const slotW = (W - PAD * 2) / 6;
    const floorW = Math.floor(slotW - 14);
    const floorH = Math.round(floorW * CARD_RATIO);
    const slotH = floorH + 14;
    const panelY = floorY + slotH * 2 + 4;
    const panelH = 72;
    const btnY = H - inset.bottom - 46;
    const handTop = panelY + panelH + 10;
    const handGap = 8;
    const avail = btnY - 8 - handTop;
    let handH = Math.floor((avail - handGap) / 2);
    let handW = Math.round(handH / CARD_RATIO);
    const maxW = Math.floor((W - PAD * 2 - 24 - handGap * 3) / 4);
    if (handW > maxW) {
      handW = maxW;
      handH = Math.round(handW * CARD_RATIO);
    }
    // 손패 두 줄을 남는 공간 가운데에 배치
    const handY = handTop + Math.max(0, Math.floor((avail - (handH * 2 + handGap)) / 2));
    return {
      hudY,
      capY,
      capH,
      floorY,
      slotW,
      slotH,
      floorW,
      floorH,
      panelY,
      panelH,
      handY,
      handW,
      handH,
      handGap,
      btnY,
      pileX: PAD + 32,
      pileY: panelY + panelH / 2,
      capCardW: 30,
    };
  }

  private buildStatic() {
    const L = this.L;
    this.add.rectangle(W / 2, H / 2, W, H, 0x1e5631);
    // 바닥 영역 (담요)
    this.add
      .rectangle(W / 2, L.floorY + L.slotH, W - PAD, L.slotH * 2 + 4, 0x2e7d32)
      .setStrokeStyle(2, 0x1b5e20);

    // HUD
    this.hudRound = this.add.text(PAD, L.hudY + 14, '', textStyle(14, '#ffffff', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.hudTarget = this.add.text(W / 2, L.hudY + 14, '', textStyle(15, '#ffe082', { fontStyle: 'bold' })).setOrigin(0.5);
    this.hudTurns = this.add.text(W - PAD, L.hudY + 14, '', textStyle(14, '#ffffff', { fontStyle: 'bold' })).setOrigin(1, 0.5);

    // 먹은 패 영역
    this.add.rectangle(W / 2, L.capY + L.capH / 2, W - PAD, L.capH, 0x000000, 0.25);
    const gw = (W - PAD * 2) / 4;
    KIND_ORDER.forEach((k, i) => {
      const t = this.add.text(PAD + gw * i + 4, L.capY + 3, '', textStyle(11, '#cde6d0', { fontStyle: 'bold' }));
      this.capLabels.set(k, t);
    });

    // 점수 패널 + 더미
    const L2 = L;
    this.add.rectangle(W / 2, L2.panelY + L2.panelH / 2, W - PAD, L2.panelH, 0x000000, 0.4).setStrokeStyle(1, 0xffffff, 0.12);
    const pileW = 40;
    this.pileImg = this.add.image(L.pileX, L.pileY - 4, CARD_BACK_KEY).setDisplaySize(pileW, pileW * CARD_RATIO);
    this.pileText = this.add
      .text(L.pileX, L.pileY + 28, '', textStyle(11, '#ffffff', { fontStyle: 'bold', backgroundColor: '#00000088', padding: { x: 3, y: 1 } }))
      .setOrigin(0.5);
    const cx = PAD + 70;
    this.yakuText = this.add.text(cx, L.panelY + 6, '', textStyle(12, '#ffe082', { wordWrap: { width: W - cx - PAD - 6 } }));
    const fy = L.panelY + 44;
    this.chipsText = this.add.text(cx + 30, fy, '0', textStyle(24, '#4fc3f7', { fontStyle: 'bold' })).setOrigin(0.5);
    this.add.text(cx + 66, fy, '×', textStyle(18, '#ffffff')).setOrigin(0.5);
    this.multText = this.add.text(cx + 100, fy, '1', textStyle(24, '#ef5350', { fontStyle: 'bold' })).setOrigin(0.5);
    this.add.text(cx + 136, fy, '=', textStyle(18, '#ffffff')).setOrigin(0.5);
    this.totalText = this.add.text(W - PAD - 10, fy, '0', textStyle(24, '#ffffff', { fontStyle: 'bold' })).setOrigin(1, 0.5);
    this.progressBar = this.add.graphics();

    // 버튼
    const bw = (W - PAD * 2 - 8) / 2;
    new Button(this, PAD + bw / 2, L.btnY + 22, bw, 44, '⟳ 새로 섞기', () => {
      if (!this.busy) this.startRound();
    });
    this.stopBtn = new Button(
      this,
      W - PAD - bw / 2,
      L.btnY + 22,
      bw,
      44,
      '✋ 스톱 (점수 확정)',
      () => this.onStop(),
      { off: 0xd35400, on: 0xd35400 },
    );

    // 빈 곳 탭 → 선택 해제
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0 && !this.busy) this.select(null);
    });
  }

  // ───────────────────────── 판 시작 ─────────────────────────

  private startRound() {
    this.overlay?.destroy();
    this.overlay = undefined;
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    this.floorSlots.clear();
    this.selected = null;

    this.state = createRound({ seed: randomSeed(), target: targetForRound(this.roundIndex) });
    this.vHand = this.state.hand.map((c) => c.uid);
    this.vFloor = this.state.floor.map((c) => c.uid);
    this.vCaptured = [];

    // 더미에서 나눠주는 연출
    const all = [...this.state.floor, ...this.state.hand];
    all.forEach((c) => {
      const sp = new CardSprite(this, c, this.L.handW, this.L.handH, false);
      sp.setPosition(this.L.pileX, this.L.pileY).setScale(40 / this.L.handW);
      this.sprites.set(c.uid, sp);
      if (this.vHand.includes(c.uid)) this.makeHandInteractive(sp);
      else this.makeFloorInteractive(sp);
    });
    this.busy = true;
    this.refreshHud();
    this.refreshScore(scoreRound(this.state));

    const handSet = new Set(this.vHand);
    const order = [...this.vFloor, ...this.vHand];
    const promises = order.map(
      (uid, i) =>
        new Promise<void>((resolve) => {
          this.time.delayedCall(i * 45, async () => {
            const sp = this.sprites.get(uid)!;
            const pos = handSet.has(uid) ? this.handPos(this.vHand.indexOf(uid)) : this.floorPosFor(uid);
            await this.tweenTo(sp, { x: pos.x, y: pos.y, scale: pos.scale }, 260);
            await sp.flipUp(160);
            resolve();
          });
        }),
    );
    Promise.all(promises).then(() => {
      this.layoutFloor(0);
      this.busy = false;
      this.refreshHints();
    });
  }

  // ───────────────────────── 위치 계산 ─────────────────────────

  private handPos(i: number) {
    const L = this.L;
    const total = this.vHand.length;
    const row = i < 4 ? 0 : 1;
    const inRow = row === 0 ? Math.min(total, 4) : total - 4;
    const col = row === 0 ? i : i - 4;
    const rowW = inRow * L.handW + (inRow - 1) * L.handGap;
    const x0 = (W - rowW) / 2 + L.handW / 2;
    return {
      x: x0 + col * (L.handW + L.handGap),
      y: L.handY + L.handH / 2 + row * (L.handH + L.handGap),
      scale: 1,
    };
  }

  private monthOf(uid: string): Month {
    return getCardDef(this.sprites.get(uid)!.card.defId).month;
  }

  /** 월마다 바닥 칸 하나. 새 월은 비어 있는 첫 칸 */
  private slotFor(month: Month): number {
    let s = this.floorSlots.get(month);
    if (s === undefined) {
      const used = new Set(this.floorSlots.values());
      s = 0;
      while (used.has(s)) s++;
      this.floorSlots.set(month, s);
    }
    return s;
  }

  private floorPosFor(uid: string) {
    const L = this.L;
    const month = this.monthOf(uid);
    const slot = this.slotFor(month);
    const group = this.vFloor.filter((u) => this.monthOf(u) === month);
    const k = Math.max(0, group.indexOf(uid));
    const col = slot % 6;
    const row = Math.floor(slot / 6);
    return {
      x: PAD + col * L.slotW + L.slotW / 2 - 5 + k * 6,
      y: L.floorY + row * L.slotH + L.slotH / 2 - 5 + k * 5,
      scale: L.floorW / L.handW,
      depth: 10 + k,
    };
  }

  // ───────────────────────── 배치(연출) ─────────────────────────

  private tweenTo(target: object, props: Record<string, number>, duration: number, ease = 'Cubic.Out'): Promise<void> {
    return new Promise((resolve) => {
      if (duration <= 0) {
        Object.assign(target, props);
        return resolve();
      }
      this.tweens.add({ targets: target, ...props, duration, ease, onComplete: () => resolve() });
    });
  }

  private wait(ms: number) {
    return new Promise<void>((r) => this.time.delayedCall(ms, r));
  }

  private layoutHand(duration = 200) {
    return Promise.all(
      this.vHand.map((uid, i) => {
        const sp = this.sprites.get(uid)!;
        const p = this.handPos(i);
        sp.setDepth(50 + i);
        const lift = uid === this.selected ? -14 : 0;
        return this.tweenTo(sp, { x: p.x, y: p.y + lift, scale: 1 }, duration);
      }),
    );
  }

  private layoutFloor(duration = 240) {
    // 바닥에서 사라진 월의 칸은 비움
    const months = new Set(this.vFloor.map((u) => this.monthOf(u)));
    for (const m of [...this.floorSlots.keys()]) if (!months.has(m)) this.floorSlots.delete(m);
    return Promise.all(
      this.vFloor.map((uid) => {
        const sp = this.sprites.get(uid)!;
        const p = this.floorPosFor(uid);
        sp.setDepth(p.depth);
        return this.tweenTo(sp, { x: p.x, y: p.y, scale: p.scale }, duration);
      }),
    );
  }

  /** 먹은 패를 종류별로 배치. 국진처럼 역할이 바뀌는 카드는 점수 계산 결과의 역할을 따름 */
  private layoutCaptured(duration = 300) {
    const L = this.L;
    const caps = this.vCaptured.map((u) => this.sprites.get(u)!.card);
    const roles = scoreCaptured({ captured: caps, modifiers: this.state.modifiers }).roles;
    const gw = (W - PAD * 2) / 4;
    const cw = L.capCardW;
    const scale = cw / L.handW;
    const promises: Promise<void>[] = [];
    for (const [gi, kind] of KIND_ORDER.entries()) {
      const group = this.vCaptured.filter((u) => roles[u]?.kind === kind);
      const label = kind === 'pi' ? `피 ${group.reduce((s, u) => s + roles[u].piValue, 0)}장` : `${KIND_LABEL[kind]} ${group.length}`;
      this.capLabels.get(kind)!.setText(label);
      const step = group.length > 1 ? Math.min(cw * 0.7, (gw - cw - 6) / (group.length - 1)) : 0;
      group.forEach((uid, i) => {
        const sp = this.sprites.get(uid)!;
        sp.setDepth(20 + i).setHighlight(null);
        sp.removeInteractive();
        promises.push(
          this.tweenTo(sp, { x: PAD + gw * gi + 3 + cw / 2 + i * step, y: L.capY + 20 + (cw * CARD_RATIO) / 2, scale }, duration),
        );
      });
    }
    return Promise.all(promises);
  }

  // ───────────────────────── 입력 ─────────────────────────

  private makeHandInteractive(sp: CardSprite) {
    sp.setInteractive({ useHandCursor: true, draggable: true });
    sp.on('pointerdown', () => (this.wasDragged = false));
    sp.on('pointerup', () => {
      if (this.wasDragged || this.busy || !this.vHand.includes(sp.uid)) return;
      if (this.selected === sp.uid) void this.doPlay(sp.uid);
      else this.select(sp.uid);
    });
    sp.on('dragstart', () => {
      if (this.busy || !this.vHand.includes(sp.uid)) return;
      this.wasDragged = true;
      this.select(sp.uid, false);
      sp.setDepth(200);
      this.tweens.add({ targets: sp, scale: 0.85, duration: 100 });
    });
    sp.on('drag', (_p: Phaser.Input.Pointer, x: number, y: number) => {
      if (this.busy || !this.wasDragged) return;
      sp.setPosition(x, y);
    });
    sp.on('dragend', (p: Phaser.Input.Pointer) => {
      if (this.busy || !this.wasDragged) return;
      if (p.worldY < this.L.handY - 6) {
        // 놓은 위치 아래의 같은 월 바닥 카드 = 짝 선택
        const target = this.floorCardAt(p.worldX, p.worldY, sp.uid);
        void this.doPlay(sp.uid, target);
      } else {
        this.select(null);
      }
    });
  }

  private makeFloorInteractive(sp: CardSprite) {
    sp.setInteractive({ useHandCursor: true });
    sp.on('pointerup', () => {
      if (this.busy || !this.selected || !this.vFloor.includes(sp.uid)) return;
      if (this.monthOf(sp.uid) === this.monthOf(this.selected)) void this.doPlay(this.selected, sp.uid);
    });
  }

  private floorCardAt(x: number, y: number, handUid: string): string | undefined {
    const month = this.monthOf(handUid);
    const hits = this.vFloor.filter((u) => {
      if (this.monthOf(u) !== month) return false;
      const sp = this.sprites.get(u)!;
      const w = sp.cw * sp.scaleX;
      const h = sp.ch * sp.scaleY;
      return Math.abs(x - sp.x) <= w / 2 + 4 && Math.abs(y - sp.y) <= h / 2 + 4;
    });
    return hits[hits.length - 1];
  }

  private select(uid: string | null, relayout = true) {
    this.selected = uid;
    if (relayout) void this.layoutHand(120);
    this.refreshHints();
  }

  /** 짝이 있는 손패에 초록 테두리, 고른 카드는 노란 테두리 + 바닥의 짝도 노란 테두리 */
  private refreshHints() {
    for (const uid of this.vHand) {
      const sp = this.sprites.get(uid)!;
      const hasMatch = floorMatches(this.state, sp.card).length > 0;
      sp.setHighlight(uid === this.selected ? COLOR_SELECT : hasMatch ? COLOR_MATCH : null, uid === this.selected ? 4 : 3);
    }
    const selMonth = this.selected ? this.monthOf(this.selected) : null;
    for (const uid of this.vFloor) {
      this.sprites.get(uid)!.setHighlight(selMonth !== null && this.monthOf(uid) === selMonth ? COLOR_SELECT : null, 5);
    }
  }

  // ───────────────────────── 턴 진행 ─────────────────────────

  private async doPlay(handUid: string, targetUid?: string) {
    if (this.busy || isRoundOver(this.state)) return;
    this.busy = true;
    this.selected = null;
    const { state, events } = playCard(this.state, handUid, targetUid);
    for (const uid of this.vFloor) this.sprites.get(uid)!.setHighlight(null);
    this.sprites.get(handUid)!.setHighlight(null);
    await this.animateEvents(events);
    this.state = state;
    this.refreshHud();
    this.refreshScore(scoreRound(state));
    this.refreshHints();
    if (isRoundOver(state)) await this.finish();
    else this.busy = false;
  }

  private async animateEvents(events: TurnEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'play': {
          this.vHand = this.vHand.filter((u) => u !== ev.card.uid);
          this.vFloor.push(ev.card.uid);
          this.sprites.get(ev.card.uid)!.removeAllListeners().removeInteractive();
          this.makeFloorInteractive(this.sprites.get(ev.card.uid)!);
          await Promise.all([this.layoutFloor(260), this.layoutHand(260)]);
          break;
        }
        case 'flip': {
          const sp = new CardSprite(this, ev.card, this.L.handW, this.L.handH, false);
          sp.setPosition(this.L.pileX, this.L.pileY - 4).setScale(40 / this.L.handW).setDepth(300);
          this.sprites.set(ev.card.uid, sp);
          this.makeFloorInteractive(sp);
          this.pileText.setText(String(this.state.drawPile.length - 1));
          await this.tweenTo(sp, { y: this.L.pileY - 40, scale: this.L.floorW / this.L.handW }, 140);
          await sp.flipUp(200);
          await this.wait(120);
          this.vFloor.push(ev.card.uid);
          await this.layoutFloor(260);
          break;
        }
        case 'jjok':
          await this.toast('쪽!', '#4fc3f7');
          break;
        case 'ppeok':
          await this.toast('뻑!', '#ef5350');
          break;
        case 'ttadak':
          await this.toast('따닥!', '#ffd54f');
          break;
        case 'capture': {
          await this.wait(120);
          const ids = new Set(ev.cards.map((c) => c.uid));
          this.vFloor = this.vFloor.filter((u) => !ids.has(u));
          this.vCaptured.push(...ev.cards.map((c) => c.uid));
          await Promise.all([this.layoutFloor(240), this.layoutCaptured(320)]);
          break;
        }
      }
    }
  }

  private toast(text: string, color: string): Promise<void> {
    const L = this.L;
    const t = this.add
      .text(W / 2, L.floorY + L.slotH, text, textStyle(54, color, { fontStyle: 'bold', stroke: '#000000', strokeThickness: 6 }))
      .setOrigin(0.5)
      .setDepth(500)
      .setScale(0.3);
    return new Promise((resolve) => {
      this.tweens.add({
        targets: t,
        scale: 1,
        duration: 220,
        ease: 'Back.Out',
        onComplete: () =>
          this.tweens.add({
            targets: t,
            alpha: 0,
            y: t.y - 30,
            delay: 380,
            duration: 220,
            onComplete: () => {
              t.destroy();
              resolve();
            },
          }),
      });
    });
  }

  private onStop() {
    if (this.busy || isRoundOver(this.state)) return;
    if (this.state.turnsLeft === this.state.turnsTotal) {
      void this.toast('한 장은 내야 해요', '#ffffff');
      return;
    }
    this.busy = true;
    this.state = stopRound(this.state);
    void this.finish();
  }

  // ───────────────────────── 화면 갱신 ─────────────────────────

  private refreshHud() {
    const s = this.state;
    this.hudRound.setText(`${this.roundIndex + 1}판`);
    this.hudTarget.setText(`목표 ${s.target.toLocaleString('ko-KR')}점`);
    this.hudTurns.setText(`턴 ${s.turnsLeft}/${s.turnsTotal}`);
    this.pileText.setText(String(s.drawPile.length));
    this.pileImg.setVisible(s.drawPile.length > 0);
    this.stopBtn.setAlpha(isRoundOver(s) ? 0.4 : 1);
  }

  private refreshScore(r: ScoreResult) {
    this.yakuText.setText(r.yaku.length ? r.yaku.map((y) => `${y.label} +${y.points}`).join(' · ') : '족보 없음');
    this.setScoreTexts(r.chips, r.mult, r.total);
    this.drawProgress(r.total);
  }

  private setScoreTexts(chips: number, mult: number, total: number | null) {
    this.chipsText.setText(String(chips));
    this.multText.setText(Number.isInteger(mult) ? String(mult) : mult.toFixed(1));
    this.totalText.setText(total === null ? '' : total.toLocaleString('ko-KR'));
  }

  private drawProgress(total: number) {
    const L = this.L;
    const x = PAD + 70;
    const w = W - PAD - 10 - x;
    const y = L.panelY + L.panelH - 9;
    const ratio = Math.min(1, total / this.state.target);
    this.progressBar.clear();
    this.progressBar.fillStyle(0xffffff, 0.15).fillRoundedRect(x, y, w, 5, 2);
    this.progressBar.fillStyle(ratio >= 1 ? 0x69f0ae : 0xffd54f).fillRoundedRect(x, y, Math.max(4, w * ratio), 5, 2);
  }

  // ───────────────────────── 판 끝: 점수 연출 ─────────────────────────

  private async finish() {
    this.busy = true;
    this.refreshHud();
    await this.wait(250);
    const { score, cleared } = finishRound(this.state);
    await this.playScoreSteps(score);
    await this.wait(350);
    this.showResult(score, cleared);
  }

  private playScoreSteps(r: ScoreResult): Promise<void> {
    return new Promise((resolve) => {
      this.setScoreTexts(0, 1, null);
      this.drawProgress(0);
      if (r.steps.length === 0) {
        this.refreshScore(r);
        return resolve();
      }
      const stepMs = Math.max(110, Math.min(280, 3200 / r.steps.length));
      r.steps.forEach((s, i) => {
        this.time.delayedCall(i * stepMs, () => {
          this.setScoreTexts(s.chips, s.mult, null);
          const target = s.op === 'chips' ? this.chipsText : this.multText;
          this.tweens.add({ targets: target, scale: { from: 1.5, to: 1 }, duration: stepMs * 0.9, ease: 'Back.Out' });
          this.yakuText.setText(`${s.label}  ${s.op === 'chips' ? '칩' : '배율'} ${s.op === 'xmult' ? '×' : '+'}${s.amount}`);
          if (s.cardUid) {
            const sp = this.sprites.get(s.cardUid);
            if (sp) {
              sp.setHighlight(COLOR_SELECT, 6);
              this.tweens.add({ targets: sp, y: sp.y - 8, duration: stepMs / 2, yoyo: true, onComplete: () => sp.setHighlight(null) });
            }
          }
        });
      });
      this.time.delayedCall(r.steps.length * stepMs + 150, () => {
        const counter = { v: 0 };
        this.tweens.add({
          targets: counter,
          v: r.total,
          duration: 800,
          ease: 'Cubic.Out',
          onUpdate: () => {
            this.totalText.setText(Math.floor(counter.v).toLocaleString('ko-KR'));
            this.drawProgress(counter.v);
          },
          onComplete: () => {
            this.refreshScore(r);
            this.tweens.add({ targets: this.totalText, scale: { from: 1.6, to: 1 }, duration: 420, ease: 'Back.Out' });
            resolve();
          },
        });
      });
    });
  }

  private showResult(score: ScoreResult, cleared: boolean) {
    const s = this.state;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
    const pw = W - 60;
    const ph = 300;
    const py = H / 2;
    const panel = this.add.graphics();
    panel.fillStyle(cleared ? 0x1b5e20 : 0x4a1010).fillRoundedRect(W / 2 - pw / 2, py - ph / 2, pw, ph, 18);
    panel.lineStyle(3, cleared ? 0x69f0ae : 0xef5350).strokeRoundedRect(W / 2 - pw / 2, py - ph / 2, pw, ph, 18);
    const title = this.add
      .text(W / 2, py - ph / 2 + 44, cleared ? '클리어!' : '실패…', textStyle(40, cleared ? '#69f0ae' : '#ef9a9a', { fontStyle: 'bold' }))
      .setOrigin(0.5);
    const scoreLine = this.add
      .text(W / 2, py - ph / 2 + 100, `${score.total.toLocaleString('ko-KR')} / ${s.target.toLocaleString('ko-KR')}점`, textStyle(24, '#ffffff', { fontStyle: 'bold' }))
      .setOrigin(0.5);
    const yaku = score.yaku.length ? score.yaku.map((y) => y.label).join(' · ') : '족보 없음';
    const extra: string[] = [];
    if (s.stats.jjok) extra.push(`쪽 ${s.stats.jjok}`);
    if (s.stats.ppeok) extra.push(`뻑 ${s.stats.ppeok}`);
    if (s.stats.ttadak) extra.push(`따닥 ${s.stats.ttadak}`);
    if (s.turnsLeft > 0) extra.push(`남은 턴 ${s.turnsLeft}`);
    const detail = this.add
      .text(W / 2, py - ph / 2 + 150, `${yaku}\n칩 ${score.chips} × 배율 ${score.mult}${extra.length ? `\n${extra.join(' · ')}` : ''}`, textStyle(14, '#e0e0e0', { align: 'center', lineSpacing: 6 }))
      .setOrigin(0.5, 0);
    const btn = new Button(
      this,
      W / 2,
      py + ph / 2 - 42,
      pw - 60,
      48,
      cleared ? `다음 판 (목표 ${targetForRound(this.roundIndex + 1)}점) ▶` : '1판부터 다시',
      () => {
        this.roundIndex = cleared ? this.roundIndex + 1 : 0;
        this.startRound();
      },
      cleared ? { off: 0x2e7d32, on: 0x2e7d32 } : { off: 0xc62828, on: 0xc62828 },
    );
    this.overlay = this.add.container(0, 0, [dim, panel, title, scoreLine, detail, btn]).setDepth(1000);
    this.overlay.setAlpha(0);
    this.tweens.add({ targets: this.overlay, alpha: 1, duration: 250 });
    this.tweens.add({ targets: title, scale: { from: 0.4, to: 1 }, duration: 400, ease: 'Back.Out' });
  }
}
