// 1단계 확인용 화면: 48장 카드를 탭해서 "먹은 패"로 만들면 족보와 칩×배율이 바로 계산됨.
// ▶ 버튼으로 점수 연출(칩·배율이 하나씩 올라가는 것)을 미리 볼 수 있음.
import Phaser from 'phaser';
import { BOSSES } from '../core/bosses';
import { CARD_DEFS, makeCard } from '../core/cards';
import type { Modifier } from '../core/modifiers';
import { RELICS } from '../core/relics';
import { randomSeed, Rng } from '../core/rng';
import { scoreCaptured, type ScoreResult } from '../core/scoring';
import type { CardInstance, SpecialId } from '../core/types';
import { H, W, safeInsets, setupCamera, textStyle } from '../layout';
import { storage } from '../platform/storage';
import { CARD_RATIO, cardTextureKey } from '../render/CardRenderer';
import { Button } from '../ui/Button';

const SAVE_KEY = 'debug-scene';
const SAVE_VERSION = 1;
const TURNS_LEFT = 3;

const TOGGLES: { id: string; label: string; mod: Modifier }[] = [
  { id: 'bigwang_full', label: '☂️ 비광정상', mod: RELICS.bigwang_full },
  { id: 'hongdan_mult3', label: '🎀 홍단+3', mod: RELICS.hongdan_mult3 },
  { id: 'turns_left_chips10', label: `⏳ 턴당+10`, mod: RELICS.turns_left_chips10 },
  { id: 'no_ssangpi', label: '👹 쌍피무효', mod: BOSSES.no_ssangpi },
  { id: 'half_gwang', label: '👹 광절반', mod: BOSSES.half_gwang },
];

const SPECIAL_MODES: (SpecialId | null)[] = [null, 'golden_pi', 'wild_gwang', 'copy'];
const SPECIAL_LABEL: Record<SpecialId, string> = { golden_pi: '황금 피', wild_gwang: '와일드 광', copy: '복사' };
const SPECIAL_BADGE: Record<SpecialId, { text: string; color: number }> = {
  golden_pi: { text: '金', color: 0xf1c40f },
  wild_gwang: { text: 'W', color: 0x9b59b6 },
  copy: { text: '複', color: 0x16a085 },
};

interface SaveData {
  selected: string[];
  specials: Record<string, SpecialId>;
  toggles: string[];
}

interface CardView {
  id: string;
  container: Phaser.GameObjects.Container;
  outline: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Container;
  badgeBg: Phaser.GameObjects.Graphics;
  badgeText: Phaser.GameObjects.Text;
  order: Phaser.GameObjects.Text;
}

export class DebugScene extends Phaser.Scene {
  private selected: string[] = [];
  private specials: Record<string, SpecialId> = {};
  private toggles = new Set<string>();
  private specialMode = 0;
  private views = new Map<string, CardView>();
  private cardW = 0;
  private cardH = 0;

  private infoText!: Phaser.GameObjects.Text;
  private yakuText!: Phaser.GameObjects.Text;
  private chipsText!: Phaser.GameObjects.Text;
  private multText!: Phaser.GameObjects.Text;
  private totalText!: Phaser.GameObjects.Text;
  private stepText!: Phaser.GameObjects.Text;
  private specialBtn!: Button;
  private toggleBtns = new Map<string, Button>();
  private playing = false;

  constructor() {
    super('Debug');
  }

  async create() {
    setupCamera(this);
    const inset = safeInsets();
    const pad = 8;
    let y = inset.top;

    this.add.rectangle(W / 2, H / 2, W, H, 0x1e5631); // 담요 색 바탕
    this.add.text(W / 2, y + 12, '화투 로그 · 1단계 점수 엔진 확인', textStyle(15, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5);
    this.add
      .text(W / 2, y + 30, '카드를 탭해서 먹은 패로 만들어 보세요', textStyle(11, '#cde6d0'))
      .setOrigin(0.5);
    y += 44;

    // 카드 48장: 한 줄에 8장 (두 달씩) × 6줄
    const cols = 8;
    const gap = 4;
    this.cardW = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols);
    this.cardH = Math.round(this.cardW * CARD_RATIO);
    CARD_DEFS.forEach((def, i) => {
      const cx = pad + (i % cols) * (this.cardW + gap) + this.cardW / 2;
      const cy = y + Math.floor(i / cols) * (this.cardH + gap) + this.cardH / 2;
      this.views.set(def.id, this.makeCardView(def.id, cx, cy));
    });
    y += 6 * (this.cardH + gap) + 4;

    // 결과 패널
    // 패널이 남는 세로 공간을 채우고, 버튼은 항상 화면 아래(홈바 위)에 붙음
    const controlsH = 8 + 34 + gap + 2 + 40;
    const panelH = Math.max(124, H - inset.bottom - y - controlsH - 4);
    this.add.rectangle(W / 2, y + panelH / 2, W - pad * 2, panelH, 0x000000, 0.35).setStrokeStyle(1, 0xffffff, 0.15);
    this.infoText = this.add.text(pad + 10, y + 8, '', textStyle(12, '#cde6d0'));
    this.yakuText = this.add.text(pad + 10, y + 26, '', textStyle(13, '#ffe082', { wordWrap: { width: W - pad * 2 - 20 } }));
    const fy = y + Math.max(76, Math.round(panelH * 0.58));
    this.chipsText = this.add.text(W / 2 - 70, fy, '0', textStyle(26, '#4fc3f7', { fontStyle: 'bold' })).setOrigin(0.5);
    this.add.text(W / 2 - 18, fy, '×', textStyle(22, '#ffffff')).setOrigin(0.5);
    this.multText = this.add.text(W / 2 + 30, fy, '1', textStyle(26, '#ef5350', { fontStyle: 'bold' })).setOrigin(0.5);
    this.add.text(W / 2 + 72, fy, '=', textStyle(22, '#ffffff')).setOrigin(0.5);
    this.totalText = this.add.text(W - pad - 12, fy, '0', textStyle(26, '#ffffff', { fontStyle: 'bold' })).setOrigin(1, 0.5);
    this.add.text(W / 2 - 70, fy + 19, '칩', textStyle(10, '#4fc3f7')).setOrigin(0.5);
    this.add.text(W / 2 + 30, fy + 19, '배율', textStyle(10, '#ef5350')).setOrigin(0.5);
    this.stepText = this.add.text(W / 2, y + panelH - 5, '', textStyle(11, '#ffffff')).setOrigin(0.5, 1);
    y += panelH + 8;

    // 부적·보스 토글 (5개 한 줄)
    const tw = (W - pad * 2 - gap * 4) / 5;
    TOGGLES.forEach((t, i) => {
      const btn = new Button(this, pad + tw / 2 + i * (tw + gap), y + 17, tw, 34, t.label, (b) => {
        if (this.toggles.has(t.id)) this.toggles.delete(t.id);
        else this.toggles.add(t.id);
        b.setOn(this.toggles.has(t.id));
        this.refresh();
      }, t.mod.source === 'boss' ? { off: 0x4a235a, on: 0xc0392b } : undefined);
      this.toggleBtns.set(t.id, btn);
    });
    y += 34 + gap + 2;

    // 조작 버튼
    const bw = (W - pad * 2 - gap * 3) / 4;
    const bx = (i: number) => pad + bw / 2 + i * (bw + gap);
    this.specialBtn = new Button(this, bx(0), y + 20, bw, 40, '특수패: 끔', () => {
      this.specialMode = (this.specialMode + 1) % SPECIAL_MODES.length;
      const m = SPECIAL_MODES[this.specialMode];
      this.specialBtn.setText(`특수패:\n${m ? SPECIAL_LABEL[m] : '끔'}`).setOn(m !== null);
    });
    this.specialBtn.setText('특수패:\n끔');
    new Button(this, bx(1), y + 20, bw, 40, '🎲 랜덤 12장', () => this.randomize());
    new Button(this, bx(2), y + 20, bw, 40, '초기화', () => {
      this.selected = [];
      this.specials = {};
      this.refresh();
    });
    new Button(this, bx(3), y + 20, bw, 40, '▶ 점수 연출', () => this.playScore(), { off: 0x27ae60, on: 0x27ae60 });

    // 저장된 상태 복원 (저장 래퍼가 동작하는지 확인용)
    const saved = await storage.load<SaveData>(SAVE_KEY, SAVE_VERSION);
    if (saved) {
      this.selected = saved.selected.filter((id) => this.views.has(id));
      this.specials = saved.specials;
      saved.toggles.forEach((t) => this.toggles.add(t));
      this.toggleBtns.forEach((b, id) => b.setOn(this.toggles.has(id)));
    }
    this.refresh();
  }

  private makeCardView(id: string, x: number, y: number): CardView {
    const img = this.add.image(0, 0, cardTextureKey(id)).setDisplaySize(this.cardW, this.cardH);
    const outline = this.add.graphics();
    const badgeBg = this.add.graphics();
    const badgeText = this.add.text(0, 0, '', textStyle(10, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5);
    const badge = this.add.container(-this.cardW / 2 + 8, -this.cardH / 2 + 8, [badgeBg, badgeText]).setVisible(false);
    const order = this.add
      .text(this.cardW / 2 - 3, this.cardH / 2 - 2, '', textStyle(10, '#ffffff', { fontStyle: 'bold', backgroundColor: '#e67e22', padding: { x: 2, y: 0 } }))
      .setOrigin(1, 1);
    const container = this.add.container(x, y, [img, outline, badge, order]);
    container.setSize(this.cardW, this.cardH).setInteractive({ useHandCursor: true });
    container.on('pointerup', () => this.onCardTap(id));
    return { id, container, outline, badge, badgeBg, badgeText, order };
  }

  private onCardTap(id: string) {
    if (this.playing) return;
    const mode = SPECIAL_MODES[this.specialMode];
    if (mode) {
      // 특수패 지정 모드: 같은 효과면 해제, 아니면 지정. 지정하면 자동으로 먹은 패에 넣음
      if (this.specials[id] === mode) delete this.specials[id];
      else {
        this.specials[id] = mode;
        if (!this.selected.includes(id)) this.selected.push(id);
      }
    } else if (this.selected.includes(id)) {
      this.selected = this.selected.filter((s) => s !== id);
    } else {
      this.selected.push(id);
    }
    this.refresh();
  }

  private randomize() {
    const rng = new Rng(randomSeed());
    this.selected = rng.shuffle(CARD_DEFS.map((d) => d.id)).slice(0, 12);
    this.specials = {};
    this.refresh();
  }

  private captured(): CardInstance[] {
    return this.selected.map((id) => makeCard(id, this.specials[id], id));
  }

  private compute(): ScoreResult {
    return scoreCaptured({
      captured: this.captured(),
      modifiers: TOGGLES.filter((t) => this.toggles.has(t.id)).map((t) => t.mod),
      state: { turnsLeft: TURNS_LEFT },
    });
  }

  private refresh() {
    const r = this.compute();

    for (const v of this.views.values()) {
      const idx = this.selected.indexOf(v.id);
      const on = idx >= 0;
      v.container.setAlpha(on || this.selected.length === 0 ? 1 : 0.55);
      v.outline.clear();
      if (on) v.outline.lineStyle(3, 0xffd54f).strokeRoundedRect(-this.cardW / 2, -this.cardH / 2, this.cardW, this.cardH, 5);
      v.order.setText(on ? String(idx + 1) : '').setVisible(on);
      const sp = this.specials[v.id];
      v.badge.setVisible(!!sp);
      if (sp) {
        v.badgeBg.clear().fillStyle(SPECIAL_BADGE[sp].color).fillCircle(0, 0, 8);
        v.badgeText.setText(SPECIAL_BADGE[sp].text);
      }
    }

    const kinds = { gwang: 0, yeol: 0, tti: 0, pi: 0 };
    for (const role of Object.values(r.roles)) kinds[role.kind]++;
    this.infoText.setText(
      `먹은 패 ${this.selected.length}장 · 광 ${kinds.gwang} · 열끗 ${kinds.yeol} · 띠 ${kinds.tti} · 피 ${r.piCount}장`,
    );
    const flex = Object.entries(r.roles)
      .filter(([uid, role]) => role.label.includes('→') || role.label.startsWith('복사') || (this.specials[uid] === 'wild_gwang' && role.kind === 'gwang'))
      .map(([, role]) => role.label);
    this.yakuText.setText(
      (r.yaku.length ? r.yaku.map((y) => `${y.label} +${y.points}`).join('  ·  ') : '족보 없음') +
        (flex.length ? `\n(${flex.join(', ')})` : ''),
    );
    this.setScoreTexts(r.chips, r.mult, r.total);
    this.stepText.setText(`연출 단계 ${r.steps.length}개 · ▶ 로 재생`);

    void storage.save<SaveData>(SAVE_KEY, SAVE_VERSION, {
      selected: this.selected,
      specials: this.specials,
      toggles: [...this.toggles],
    });
  }

  private setScoreTexts(chips: number, mult: number, total: number) {
    this.chipsText.setText(String(chips));
    this.multText.setText(Number.isInteger(mult) ? String(mult) : mult.toFixed(1));
    this.totalText.setText(total.toLocaleString('ko-KR'));
  }

  /** 점수 연출 미리보기: 로그를 한 단계씩 재생 */
  private playScore() {
    if (this.playing) return;
    const r = this.compute();
    if (r.steps.length === 0) return;
    this.playing = true;
    this.setScoreTexts(0, 1, 0);
    this.totalText.setText('');

    const stepMs = Math.max(90, Math.min(260, 3000 / r.steps.length));
    r.steps.forEach((s, i) => {
      this.time.delayedCall(i * stepMs, () => {
        this.chipsText.setText(String(s.chips));
        this.multText.setText(Number.isInteger(s.mult) ? String(s.mult) : s.mult.toFixed(1));
        const target = s.op === 'chips' ? this.chipsText : this.multText;
        this.tweens.add({ targets: target, scale: { from: 1.45, to: 1 }, duration: stepMs * 0.9, ease: 'Back.Out' });
        const sign = s.op === 'xmult' ? '×' : '+';
        this.stepText.setText(`${s.label}  ${s.op === 'chips' ? '칩' : '배율'} ${sign}${s.amount}`);
        if (s.cardUid) {
          const v = this.views.get(s.cardUid);
          if (v) this.tweens.add({ targets: v.container, y: v.container.y - 6, duration: stepMs / 2, yoyo: true });
        }
      });
    });

    // 마지막에 총점이 0에서 올라감
    this.time.delayedCall(r.steps.length * stepMs + 150, () => {
      const counter = { v: 0 };
      this.tweens.add({
        targets: counter,
        v: r.total,
        duration: 700,
        ease: 'Cubic.Out',
        onUpdate: () => this.totalText.setText(Math.floor(counter.v).toLocaleString('ko-KR')),
        onComplete: () => {
          this.totalText.setText(r.total.toLocaleString('ko-KR'));
          this.tweens.add({ targets: this.totalText, scale: { from: 1.5, to: 1 }, duration: 400, ease: 'Back.Out' });
          this.stepText.setText(`최종 ${r.total.toLocaleString('ko-KR')}점`);
          this.playing = false;
        },
      });
    });
  }
}
