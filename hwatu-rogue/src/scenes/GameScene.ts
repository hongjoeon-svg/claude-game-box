// 한 판 플레이 화면 (2단계) + 보스·이어하기·엔딩 (4단계) + 소리·튜토리얼·연출 (5단계).
// 위에서부터: HUD → 먹은 패(광/열끗/띠/피) → 바닥패(월별 12칸) → 점수 패널(+더미) → 손패(2줄) → 버튼
// 손패를 끌어서 바닥에 놓거나, 탭해서 고른 뒤 한 번 더 탭(또는 짝 카드 탭)하면 냄.
import Phaser from 'phaser';
import { sound } from '../audio/sound';
import { haptics } from '../platform/haptics';
import { showCoach } from '../ui/Coach';
import { showHelp } from '../ui/Help';
import { showSettings } from '../ui/Settings';
import { targetForRound } from '../core/balance';
import { RELICS, RARITY_LABEL, type RelicId } from '../core/relics';
import type { BossId } from '../core/bosses';
import { noteRound, noteWin } from '../core/profile';
import {
  activeRelics,
  applyClear,
  bossDef,
  computeReward,
  isFinalRound,
  justReachedEnding,
  nextRoundConfig,
  REWARD,
} from '../core/run';
import { session } from '../game/session';
import { showDeckView } from '../ui/DeckView';
import { showModal } from '../ui/Modal';
import { RelicBar } from '../ui/RelicBar';
import { getCardDef } from '../core/cards';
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
  relicY: number;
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
  private relicBar!: RelicBar;
  private bgRect!: Phaser.GameObjects.Rectangle;
  /** 이번 판 보스 (없으면 null) */
  private boss: BossId | null = null;

  constructor() {
    super('Game');
  }

  create() {
    // 씬은 상점 ↔ 판을 오갈 때 재사용되므로 이전 판의 참조를 비움
    this.sprites.clear();
    this.capLabels.clear();
    this.overlay = undefined;
    this.busy = false;
    this.selected = null;
    setupCamera(this);
    this.cameras.main.fadeIn(220, 0, 0, 0);
    this.input.dragDistanceThreshold = 6;
    this.L = this.computeLayout();
    this.buildStatic();
    this.startRound();
  }

  // ───────────────────────── 레이아웃 ─────────────────────────

  private computeLayout(): Layout {
    const inset = safeInsets();
    const hudY = inset.top;
    const relicY = hudY + 28;
    const capY = relicY + 34;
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
      relicY,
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
    this.bgRect = this.add.rectangle(W / 2, H / 2, W, H, 0x1e5631);
    // 바닥 영역 (담요)
    this.add
      .rectangle(W / 2, L.floorY + L.slotH, W - PAD, L.slotH * 2 + 4, 0x2e7d32)
      .setStrokeStyle(2, 0x1b5e20);

    // HUD
    this.hudRound = this.add.text(PAD, L.hudY + 14, '', textStyle(14, '#ffffff', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.hudTarget = this.add.text(W / 2, L.hudY + 14, '', textStyle(15, '#ffe082', { fontStyle: 'bold' })).setOrigin(0.5);
    // 보스판이면 목표를 탭해서 보스 효과 다시 보기
    this.hudTarget.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      if (this.boss && !this.overlay) this.showBossInfo();
    });
    this.hudTurns = this.add.text(W - PAD, L.hudY + 14, '', textStyle(14, '#ffffff', { fontStyle: 'bold' })).setOrigin(1, 0.5);

    // 부적 줄 (탭하면 설명)
    this.relicBar = new RelicBar(this, 0, L.relicY + 16, 28, (id) => this.showRelicInfo(id));
    this.relicBar.x = (W - this.relicBar.barWidth) / 2;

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
    const menuW = 44;
    const bw = (W - PAD * 2 - 16 - menuW) / 2;
    new Button(this, PAD + menuW / 2, L.btnY + 22, menuW, 44, '☰', () => {
      if (this.busy || this.overlay) return;
      this.showMenu();
    });
    new Button(this, PAD + menuW + 8 + bw / 2, L.btnY + 22, bw, 44, '📜 덱 보기', () => {
      if (this.busy) return;
      showDeckView(this, {
        title: '내 덱',
        subtitle: `덱 ${session.run.deck.length}장 · 이번 판 더미 ${this.state.drawPile.length}장 남음`,
        deck: session.run.deck,
      });
    });
    this.stopBtn = new Button(
      this,
      W - PAD - bw / 2,
      L.btnY + 22,
      bw,
      44,
      '✋ 스톱',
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

    // 이어하기로 불러온 판이 있으면 그걸로, 없으면 새 판
    const resume = session.resumeRound;
    session.resumeRound = null;
    if (resume) {
      this.state = resume.state;
      this.boss = resume.boss;
    } else {
      const { run, config, boss } = nextRoundConfig(session.run);
      session.run = run;
      this.boss = boss;
      this.state = createRound(config);
      void session.saveRound(this.state, boss);
    }
    const run = session.run;
    const active = activeRelics(run, this.boss);
    this.relicBar.setRelics(run.relics, run.relics.filter((id) => !active.includes(id)));
    this.bgRect.setFillStyle(this.boss ? (isFinalRound(run.roundIndex) ? 0x3b0d1c : 0x4a1f33) : 0x1e5631);
    this.vHand = this.state.hand.map((c) => c.uid);
    this.vFloor = this.state.floor.map((c) => c.uid);
    this.vCaptured = this.state.captured.map((c) => c.uid);
    for (const c of this.state.captured) {
      const sp = new CardSprite(this, c, this.L.handW, this.L.handH, true);
      this.sprites.set(c.uid, sp);
    }
    void this.layoutCaptured(0);
    this.busy = true;
    this.refreshHud();
    this.refreshScore(scoreRound(this.state));
    if (this.boss && !resume) this.showBossInfo(() => this.deal());
    else this.deal();
  }

  /** 더미에서 바닥·손패를 나눠줌. 이어하기한 판이 이미 끝난 상태면 바로 점수 계산 */
  private deal() {
    // 더미에서 나눠주는 연출
    const all = [...this.state.floor, ...this.state.hand];
    all.forEach((c) => {
      const sp = new CardSprite(this, c, this.L.handW, this.L.handH, false);
      sp.setPosition(this.L.pileX, this.L.pileY).setScale(40 / this.L.handW);
      this.sprites.set(c.uid, sp);
      if (this.vHand.includes(c.uid)) this.makeHandInteractive(sp);
      else this.makeFloorInteractive(sp);
    });
    const handSet = new Set(this.vHand);
    const order = [...this.vFloor, ...this.vHand];
    const promises = order.map(
      (uid, i) =>
        new Promise<void>((resolve) => {
          this.time.delayedCall(i * 45, async () => {
            const sp = this.sprites.get(uid)!;
            const pos = handSet.has(uid) ? this.handPos(this.vHand.indexOf(uid)) : this.floorPosFor(uid);
            sound.play('deal');
            await this.tweenTo(sp, { x: pos.x, y: pos.y, scale: pos.scale }, 260);
            await sp.flipUp(160);
            resolve();
          });
        }),
    );
    Promise.all(promises).then(() => {
      this.layoutFloor(0);
      this.refreshHints();
      if (isRoundOver(this.state)) void this.finish();
      else if (!session.profile.tutorialSeen && session.run.roundIndex === 0) this.showTutorial();
      else this.busy = false;
    });
  }

  /** 첫 판 튜토리얼: 화면 각 부분을 차례로 비추며 설명 */
  private showTutorial() {
    const L = this.L;
    const handBottom = L.handY + L.handH * 2 + L.handGap;
    showCoach(
      this,
      [
        {
          title: '화투 로그에 오신 걸 환영해요!',
          text: '손패를 내서 고스톱 족보를 모으고,\n목표 점수를 넘기면 판을 깨요.\n한 판은 5턴이에요.',
        },
        {
          rect: { x: 4, y: L.handY - 6, w: W - 8, h: handBottom - L.handY + 12 },
          title: '손패',
          text: '카드를 바닥으로 끌어다 놓거나,\n탭해서 고른 뒤 한 번 더 탭하면 내요.\n초록 테두리 = 바닥에 같은 월이 있는 카드',
        },
        {
          rect: { x: 4, y: L.floorY - 2, w: W - 8, h: L.slotH * 2 + 8 },
          title: '바닥',
          text: '낸 카드와 같은 월을 먹어요.\n그다음 더미에서 1장을 뒤집어\n같은 월이 있으면 그것도 먹어요.',
        },
        {
          rect: { x: 4, y: L.capY - 2, w: W - 8, h: L.capH + 4 },
          title: '먹은 패',
          text: '광 · 열끗 · 띠 · 피로 정리돼요.\n이걸로 족보가 만들어져요.',
        },
        {
          rect: { x: 4, y: L.panelY - 2, w: W - 8, h: L.panelH + 4 },
          title: '점수 = 칩 × 배율',
          text: '먹은 카드마다 칩이 쌓이고,\n완성한 족보 점수가 배율에 더해져요.\n아래 막대가 다 차면 목표 달성!',
        },
        {
          rect: { x: W / 2 + 4, y: L.btnY - 2, w: W / 2 - 10, h: 48 },
          title: '스톱',
          text: '목표를 넘겼으면 일찍 끝내도 돼요.\n남은 턴만큼 돈을 더 받아요.',
        },
        {
          title: '이제 시작!',
          text: '판을 깨면 상점에서 부적을 사서\n점수를 키워요. 3·6판은 보스, 8판은 최종 보스!\n\n족보 목록은 ☰ 메뉴 → 도움말에서 볼 수 있어요.',
        },
      ],
      () => {
        session.profile = { ...session.profile, tutorialSeen: true };
        void session.saveProfile();
        this.busy = false;
      },
    );
  }

  private showBossInfo(onClose?: () => void) {
    if (!this.boss) return;
    const b = bossDef(this.boss);
    const final = isFinalRound(session.run.roundIndex);
    if (onClose) {
      sound.play('boss');
      haptics.impact('heavy');
    }
    showModal(this, {
      icon: b.icon,
      title: `${final ? '최종 보스' : '보스'} · ${b.name}`,
      subtitle: `${session.run.roundIndex + 1}판 · 목표 ${this.state.target.toLocaleString('ko-KR')}점 · 격파 보너스 +$${REWARD.boss}`,
      body: b.description,
      buttons: [{ label: onClose ? '도전!' : '닫기', color: onClose ? 0xc62828 : undefined }],
      onClose,
    });
  }

  private goTitle() {
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
  }

  private showMenu() {
    showModal(this, {
      icon: '⏸',
      title: '일시정지',
      body: '진행 상황은 턴마다 자동 저장돼요.\n타이틀의 「이어하기」로 돌아올 수 있어요.',
      buttons: [
        { label: '📖 도움말', onClick: () => void this.time.delayedCall(10, () => showHelp(this)) },
        { label: '⚙️ 설정', onClick: () => void this.time.delayedCall(10, () => showSettings(this)) },
        { label: '계속하기', color: 0x2e7d32 },
        { label: '타이틀로', color: 0x6d4c41, onClick: () => this.goTitle() },
      ],
    });
  }

  // ───────────────────────── 위치 계산 ─────────────────────────

  private handPos(i: number) {
    const L = this.L;
    const total = this.vHand.length;
    const perRow = Math.max(4, Math.ceil(total / 2));
    const row = i < perRow ? 0 : 1;
    const inRow = row === 0 ? Math.min(total, perRow) : total - perRow;
    const col = row === 0 ? i : i - perRow;
    // 한 줄에 5장 이상이면 겹쳐서 화면 안에 맞춤
    const step = Math.min(L.handW + L.handGap, inRow > 1 ? (W - PAD * 2 - L.handW) / (inRow - 1) : 0);
    const rowW = L.handW + (inRow - 1) * step;
    const x0 = (W - rowW) / 2 + L.handW / 2;
    return {
      x: x0 + col * step,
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
    void session.saveRound(state, this.boss);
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
          this.time.delayedCall(200, () => sound.play('place'));
          haptics.impact('light');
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
          sound.play('flip');
          await sp.flipUp(200);
          await this.wait(120);
          this.vFloor.push(ev.card.uid);
          await this.layoutFloor(260);
          break;
        }
        case 'jjok':
          sound.play('jjok');
          haptics.impact('medium');
          await this.toast('쪽!', '#4fc3f7');
          break;
        case 'ppeok':
          sound.play('ppeok');
          haptics.impact('heavy');
          this.cameras.main.shake(180, 0.006);
          await this.toast('뻑!', '#ef5350');
          break;
        case 'ttadak':
          sound.play('ttadak');
          haptics.impact('medium');
          await this.toast('따닥!', '#ffd54f');
          break;
        case 'capture': {
          await this.wait(120);
          const ids = new Set(ev.cards.map((c) => c.uid));
          this.vFloor = this.vFloor.filter((u) => !ids.has(u));
          this.vCaptured.push(...ev.cards.map((c) => c.uid));
          this.time.delayedCall(260, () => sound.play('capture'));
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
      sound.play('error');
      void this.toast('한 장은 내야 해요', '#ffffff');
      return;
    }
    this.busy = true;
    this.state = stopRound(this.state);
    void session.saveRound(this.state, this.boss);
    void this.finish();
  }

  // ───────────────────────── 화면 갱신 ─────────────────────────

  private refreshHud() {
    const s = this.state;
    const ri = session.run.roundIndex;
    this.hudRound.setText(`${ri + 1}판${isFinalRound(ri) ? '(최종)' : ''} · $${session.run.money}`);
    const icon = this.boss ? `${bossDef(this.boss).icon} ` : '';
    this.hudTarget.setText(`${icon}목표 ${s.target.toLocaleString('ko-KR')}점`);
    this.hudTarget.setColor(this.boss ? '#ff8a80' : '#ffe082');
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
          sound.play(s.op === 'chips' ? 'chip' : s.op, i);
          if (s.op === 'xmult') this.cameras.main.shake(120, 0.004);
          const target = s.op === 'chips' ? this.chipsText : this.multText;
          this.tweens.add({ targets: target, scale: { from: 1.5, to: 1 }, duration: stepMs * 0.9, ease: 'Back.Out' });
          this.yakuText.setText(`${s.label}  ${s.op === 'chips' ? '칩' : '배율'} ${s.op === 'xmult' ? '×' : '+'}${s.amount}`);
          if (s.modifierId) this.relicBar.flash(s.modifierId);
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
            sound.play('total');
            this.tweens.add({ targets: this.totalText, scale: { from: 1.6, to: 1 }, duration: 420, ease: 'Back.Out' });
            // 목표의 2배 이상이면 화면 흔들기
            if (r.total >= this.state.target * 2) {
              this.cameras.main.shake(260, 0.008);
              haptics.impact('heavy');
            }
            resolve();
          },
        });
      });
    });
  }

  private showRelicInfo(id: RelicId) {
    const r = RELICS[id];
    showModal(this, {
      icon: r.icon,
      title: r.name,
      subtitle: `${RARITY_LABEL[r.rarity]} 부적 · 점수 계산은 왼쪽부터`,
      body: r.description,
      buttons: [{ label: '닫기' }],
    });
  }

  private showResult(score: ScoreResult, cleared: boolean) {
    const s = this.state;
    const run = session.run;
    const reward = cleared ? computeReward(run, s, score.total) : null;
    const newBest = score.total > session.profile.bestScore && session.profile.bestScore > 0;
    sound.play(cleared ? 'clear' : 'fail');
    haptics.impact(cleared ? 'medium' : 'heavy');
    if (cleared) this.confetti();
    // 기록·도감 갱신. 실패하면 이어하기 삭제
    session.profile = noteRound(session.profile, {
      score: score.total,
      yaku: score.yaku.map((y) => y.id),
      roundsCleared: cleared ? run.roundIndex + 1 : run.roundIndex,
      bossBeaten: cleared ? this.boss : null,
    });
    void session.saveProfile();
    if (!cleared) void session.clearSave();
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
    const pw = W - 50;
    const lines: string[] = [];
    if (newBest) lines.push('🏆 최고 점수 갱신!');
    lines.push(score.yaku.length ? score.yaku.map((y) => y.label).join(' · ') : '족보 없음');
    const extra: string[] = [];
    if (s.stats.jjok) extra.push(`쪽 ${s.stats.jjok}`);
    if (s.stats.ppeok) extra.push(`뻑 ${s.stats.ppeok}`);
    if (s.stats.ttadak) extra.push(`따닥 ${s.stats.ttadak}`);
    if (extra.length) lines.push(extra.join(' · '));
    if (reward) {
      lines.push('');
      for (const l of reward.lines) lines.push(`${l.label}  +$${l.amount}`);
      lines.push(`합계 +$${reward.total}  →  $${run.money + reward.total}`);
    } else {
      lines.push(
        '',
        `${run.roundIndex + 1}판에서 런 종료`,
        `부적 ${run.relics.length}개 · 덱 ${run.deck.length}장`,
        `최고 기록 ${session.profile.bestRound}판 클리어`,
      );
    }
    const detail = this.add
      .text(W / 2, 0, lines.join('\n'), textStyle(14, '#e0e0e0', { align: 'center', lineSpacing: 5 }))
      .setOrigin(0.5, 0);
    const ph = 150 + detail.height + 70;
    const top = H / 2 - ph / 2;
    detail.y = top + 132;
    const panel = this.add.graphics();
    panel.fillStyle(cleared ? 0x1b5e20 : 0x4a1010).fillRoundedRect(W / 2 - pw / 2, top, pw, ph, 18);
    panel.lineStyle(3, cleared ? 0x69f0ae : 0xef5350).strokeRoundedRect(W / 2 - pw / 2, top, pw, ph, 18);
    const title = this.add
      .text(W / 2, top + 44, cleared ? '클리어!' : '실패…', textStyle(40, cleared ? '#69f0ae' : '#ef9a9a', { fontStyle: 'bold' }))
      .setOrigin(0.5);
    const scoreLine = this.add
      .text(W / 2, top + 100, `${score.total.toLocaleString('ko-KR')} / ${s.target.toLocaleString('ko-KR')}점`, textStyle(24, '#ffffff', { fontStyle: 'bold' }))
      .setOrigin(0.5);
    const btns: Button[] = [];
    if (reward) {
      btns.push(
        new Button(
          this,
          W / 2,
          top + ph - 40,
          pw - 60,
          48,
          isFinalRound(run.roundIndex) && !run.cleared
            ? '🎉 엔딩 보기 ▶'
            : `상점으로 ▶  (다음 목표 ${targetForRound(run.roundIndex + 1)}점)`,
          () => {
            const before = session.run;
            session.run = applyClear(before, reward);
            if (justReachedEnding(before, session.run)) this.showEnding();
            else {
              this.cameras.main.fadeOut(180, 0, 0, 0);
              this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Shop'));
            }
          },
          { off: 0x2e7d32, on: 0x2e7d32 },
        ),
      );
    } else {
      const hw = (pw - 60 - 10) / 2;
      btns.push(
        new Button(this, W / 2 - hw / 2 - 5, top + ph - 40, hw, 48, '🏠 타이틀로', () => this.goTitle(), {
          off: 0x5d4037,
          on: 0x5d4037,
        }),
        new Button(
          this,
          W / 2 + hw / 2 + 5,
          top + ph - 40,
          hw,
          48,
          '새 런 시작',
          () => {
            session.newRun();
            this.cameras.main.fadeOut(180, 0, 0, 0);
            this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart());
          },
          { off: 0xc62828, on: 0xc62828 },
        ),
      );
    }
    this.overlay = this.add.container(0, 0, [dim, panel, title, scoreLine, detail, ...btns]).setDepth(1000);
    this.overlay.setAlpha(0);
    this.tweens.add({ targets: this.overlay, alpha: 1, duration: 250 });
    this.tweens.add({ targets: title, scale: { from: 0.4, to: 1 }, duration: 400, ease: 'Back.Out' });
  }

  /** 8판(최종 보스)까지 깬 엔딩. 첫 엔딩이면 해금 안내 */
  private showEnding() {
    const { profile, unlocked } = noteWin(session.profile);
    session.profile = profile;
    void session.saveProfile();
    this.overlay?.destroy();
    this.overlay = undefined;
    this.cameras.main.flash(400, 255, 236, 179);
    sound.play('ending');
    haptics.impact('heavy');
    this.confetti(160);
    this.time.delayedCall(700, () => this.confetti(120));
    const run = session.run;
    const lines = [
      `${run.roundIndex}판을 모두 깼어요!`,
      `부적 ${run.relics.length}개 · 덱 ${run.deck.length}장 · $${run.money}`,
      `엔딩 ${profile.wins}회 · 런 ${profile.runs}회`,
    ];
    if (unlocked.length) {
      lines.push('', '🔓 새 부적 해금!', unlocked.map((id) => `${RELICS[id].icon} ${RELICS[id].name}`).join('\n'));
    }
    lines.push('', '계속하면 무한 모드: 목표 점수가 계속 올라가요.');
    this.overlay = showModal(this, {
      icon: '🎉',
      title: '엔딩 — 한 판 완주!',
      body: lines.join('\n'),
      dismissable: false,
      buttons: [
        {
          label: '🏠 타이틀로',
          onClick: () => {
            void session.clearSave();
            this.scene.start('Title');
          },
        },
        { label: '무한 모드 ▶', color: 0x2e7d32, onClick: () => void this.scene.start('Shop') },
      ],
    });
  }

  /** 꽃잎(색종이) 터뜨리기. 텍스처는 처음 한 번 코드로 만듦 */
  private confetti(count = 90) {
    if (!this.textures.exists('petal')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff).fillEllipse(8, 5, 16, 10);
      g.generateTexture('petal', 16, 10);
      g.destroy();
    }
    const em = this.add.particles(W / 2, this.L.panelY, 'petal', {
      speed: { min: 180, max: 460 },
      angle: { min: 200, max: 340 },
      gravityY: 520,
      lifespan: 1700,
      rotate: { min: 0, max: 360 },
      scale: { start: 0.9, end: 0.4 },
      alpha: { start: 1, end: 0 },
      tint: [0xef5350, 0xffd54f, 0x69f0ae, 0x4fc3f7, 0xf48fb1, 0xffffff],
      emitting: false,
    });
    em.setDepth(1500);
    em.explode(count);
    this.time.delayedCall(2000, () => em.destroy());
  }
}
