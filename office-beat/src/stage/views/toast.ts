// 회식 건배: 부장님이 "우리 팀의~ / 발전을!" 하고 두 박 동안 선창하면, 다음 박에 "위하여!" 탭.
// double = "위하여! 위하여!" 두 번 / hold = "원~샷!" (마시는 동안 꾹, 다 마시면 떼기)

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { clink, gulp, thud, voice } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { ChartNote } from '../../rhythm/chart';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, Person, burst, sweat } from '../art';
import { StageView, type ViewDef } from '../StageView';

const TAP_CALLS: [string, string][] = [
  ['우리 팀의~', '발전을!'],
  ['이번 분기~', '목표 달성!'],
  ['부장님의~', '건강을!'],
  ['오늘 하루~', '수고했어!'],
  ['야근은~', '이제 그만!'],
  ['다 같이~', '잔을 들고!'],
  ['사장님~', '만수무강!'],
  ['내일도~', '출근하자!'],
];
const DOUBLE_CALL: [string, string] = ['한 번으론~', '부족하지!'];
const HOLD_CALL: [string, string] = ['자 다들~', '원~샷!'];

const syllables = (s: string) => s.replace(/[~!\s]/g, '').length;

class ToastView extends StageView {
  readonly hint = '부장님 선창 두 박 뒤에 "위하여!" 탭 · 원샷은 꾹~';
  popupY = 300;
  private boss!: Boss;
  private blush!: Phaser.GameObjects.Graphics;
  private mates: Person[] = [];
  private caption!: Phaser.GameObjects.Text;
  private answer!: Phaser.GameObjects.Text;
  private glass!: Phaser.GameObjects.Container;
  private liquid!: Phaser.GameObjects.Rectangle;
  private glassAt = -1e9;
  private drinking = false;
  private drinkStart = 0;
  private drinkEnd = 1;
  private nextGulp = 0;
  private lastT = 0;
  private answerUntil = 0;

  protected build(): void {
    const s = this.scene;
    const top = this.c.top;
    // 고깃집
    s.add.rectangle(GAME_W / 2, 0, GAME_W, 844, 0x5b3a2b).setOrigin(0.5, 0);
    const deco = s.add.graphics();
    deco.fillStyle(0x6e4836, 1);
    for (let x = 0; x < GAME_W; x += 48) deco.fillRect(x, 0, 24, 560);
    // 차림표 + 등
    deco.fillStyle(0xf3e6c4, 1).fillRect(26, top + 70, 90, 120);
    for (const x of [278, 346]) {
      deco.lineStyle(2, 0x2a1a12, 1).lineBetween(x, top + 50, x, top + 76);
      deco.fillStyle(0xffd23f, 0.2).fillCircle(x, top + 98, 30);
      deco.fillStyle(0xe8473c, 1).fillEllipse(x, top + 98, 30, 40);
    }
    text(s, 71, top + 130, '삼겹살\n목살\n소주\n맥주', 13, { color: '#5b3a2b', lineSpacing: 6 });

    this.caption = text(s, GAME_W / 2, top + 220, '', 28, { color: '#ffffff' }).setDepth(50).setStroke('#2a1a12', 7);
    this.answer = text(s, GAME_W / 2, top + 220, '', 40, { color: COLORS.gold }).setDepth(51).setStroke('#2a1a12', 8).setAlpha(0);

    this.mates.push(new Person(s, 70, 470, { shirt: 0x55a37a, scale: 1.1 }));
    this.mates.push(new Person(s, 320, 470, { shirt: 0xd58a5b, long: true, tie: null, scale: 1.1 }));
    this.boss = new Boss(s, GAME_W / 2, 400, 0.85, 1);
    this.boss.moveBubble(GAME_W / 2 + 110, 290);
    this.blush = s.add.graphics();
    this.blush.fillStyle(0xff4d4d, 1).fillCircle(-40, 8, 16).fillCircle(40, 8, 16).fillCircle(0, 2, 9);
    this.blush.setAlpha(0);
    this.boss.root.add(this.blush);
    // 다른 사람들 잔
    for (const [x, y] of [[112, 470], [278, 470], [GAME_W / 2 + 70, 410]] as const) {
      const g = s.add.graphics();
      g.fillStyle(0xffffff, 0.75).fillRect(-9, -14, 18, 24);
      g.fillStyle(0xdff3ff, 1).fillRect(-7, -6, 14, 14);
      g.setPosition(x, y);
    }

    // 테이블 + 불판
    s.add.rectangle(GAME_W / 2, 560, GAME_W, 300, 0x8a5a3b).setOrigin(0.5, 0);
    s.add.rectangle(GAME_W / 2, 560, GAME_W, 12, 0x6b4229).setOrigin(0.5, 0);
    const grill = s.add.graphics();
    grill.fillStyle(0x2a2a2a, 1).fillEllipse(GAME_W / 2, 625, 210, 70);
    grill.lineStyle(2, 0x555555, 1);
    for (let k = -3; k <= 3; k++) grill.lineBetween(GAME_W / 2 + k * 26 - 10, 600, GAME_W / 2 + k * 26 + 10, 650);
    grill.fillStyle(0xe8a87c, 1);
    for (let k = -2; k <= 2; k++) grill.fillRoundedRect(GAME_W / 2 + k * 34 - 12, 612, 24, 26, 5);
    grill.fillStyle(0xffffff, 0.5);
    for (let k = -2; k <= 2; k++) grill.fillRect(GAME_W / 2 + k * 34 - 12, 620, 24, 4);
    // 소주병
    for (const x of [40, 350]) {
      grill.fillStyle(0x2e8b57, 1).fillRoundedRect(x - 12, 560, 24, 60, 6).fillRect(x - 5, 540, 10, 22);
      grill.fillStyle(0xffffff, 0.9).fillRect(x - 10, 580, 20, 16);
    }

    // 내 손 + 잔
    const hand = s.add.graphics();
    hand.fillStyle(0xf2c9a0, 1).fillRoundedRect(-26, 8, 52, 70, 22);
    hand.fillStyle(0x5b7bd5, 1).fillRect(-30, 64, 60, 60);
    const glass = s.add.graphics();
    glass.fillStyle(0xffffff, 0.55).fillRect(-18, -34, 36, 46);
    glass.lineStyle(2, 0xffffff, 0.9).strokeRect(-18, -34, 36, 46);
    this.liquid = s.add.rectangle(0, 10, 32, 30, 0xdff3ff).setOrigin(0.5, 1);
    this.glass = s.add.container(GAME_W / 2, 740, [hand, glass, this.liquid]).setDepth(30);
  }

  private callFor(n: ChartNote, idx: number): [string, string] {
    if (n.type === 'hold') return HOLD_CALL;
    if (n.type === 'double') return DOUBLE_CALL;
    return TAP_CALLS[idx % TAP_CALLS.length];
  }

  cues(): ScheduledEvent[] {
    const ev: ScheduledEvent[] = [];
    const ctx = this.c.audio;
    let tapIdx = 0;
    for (const { note, beat } of this.notes()) {
      const call = this.callFor(note, note.type === 'tap' ? tapIdx++ : 0);
      call.forEach((phrase, k) => {
        const n = syllables(phrase);
        const step = Math.min(0.25, 0.9 / n);
        for (let j = 0; j < n; j++) {
          const last = j === n - 1;
          const pitch = (k === 0 ? 150 : 175) * (last ? 1.15 : 1) * (1 + (j % 2) * 0.05);
          ev.push({ t: this.sec(beat - 2 + k + j * step), play: (w, o) => voice(ctx, o, w, pitch, last ? 0.2 : 0.1, 0.15) });
        }
      });
    }
    return ev;
  }

  /** 지금 보여줄 선창 문구 */
  private currentCall(t: number): string {
    const b = (t - this.c.chart.offsetMs / 1000) / this.c.spb;
    let tapIdx = 0;
    for (const { note, beat } of this.notes()) {
      const call = this.callFor(note, note.type === 'tap' ? tapIdx++ : 0);
      if (b >= beat - 2 && b < beat) return b < beat - 1 ? call[0] : `${call[0]}\n${call[1]}`;
    }
    return '';
  }

  update(t: number): void {
    this.lastT = t;
    const call = this.currentCall(t);
    if (call !== this.caption.text) {
      this.caption.setText(call);
      if (call) {
        this.caption.setScale(1.2);
        this.scene.tweens.add({ targets: this.caption, scale: 1, duration: 100 });
        this.boss.root.setY(392);
        this.scene.tweens.add({ targets: this.boss.root, y: 400, duration: 140 });
      }
    }
    this.caption.setAlpha(performance.now() < this.answerUntil ? 0 : 1);
    this.answer.setAlpha(performance.now() < this.answerUntil ? 1 : 0);

    // 잔 들기 연출
    const e = performance.now() - this.glassAt;
    if (this.drinking) {
      const k = Phaser.Math.Clamp((t - this.drinkStart) / (this.drinkEnd - this.drinkStart), 0, 1);
      this.glass.setY(640).setAngle(-35 - k * 50);
      this.liquid.height = 30 * (1 - k);
      if (t >= this.nextGulp) {
        gulp(this.c.audio, this.c.sfx, this.now);
        this.nextGulp += this.c.spb / 2;
      }
    } else {
      const f = e < 60 ? e / 60 : e < 260 ? 1 - (e - 60) / 200 : 0;
      this.glass.setY(740 - 110 * f).setAngle(0);
    }

    // 갈수록 취하는 부장님
    const progress = Phaser.Math.Clamp(t / (this.sec(this.c.chart.lengthBeats) || 1), 0, 1);
    this.blush.setAlpha(0.15 + progress * 0.6);
    this.boss.update();
    const sway = Math.sin(t * 2.2) * progress * 6;
    this.boss.root.setAngle(sway);
  }

  private shout(s: string, color = COLORS.gold): void {
    this.answer.setText(s).setColor(color).setScale(1.3);
    this.scene.tweens.add({ targets: this.answer, scale: 1, duration: 120, ease: 'Back.Out' });
    this.answerUntil = performance.now() + 420;
  }

  onHit(index: number, grade: 'perfect' | 'good'): void {
    const perfect = grade === 'perfect';
    this.glassAt = performance.now();
    const n = this.note(index);
    if (n.type === 'hold') {
      this.shout('원샷!');
      return;
    }
    clink(this.c.audio, this.c.sfx, this.now, perfect);
    // 다 같이 "위하여!"
    for (const [k, p] of [[0, 210], [0.06, 260], [0.12, 300]] as const) voice(this.c.audio, this.c.sfx, this.now + k, p, 0.14, 0.09);
    this.shout(n.type === 'double' && this.c.points[index].part === 1 ? '위하여!!' : '위하여!');
    burst(this.scene, GAME_W / 2 + Phaser.Math.Between(-30, 30), 600, '짠!', 30, perfect ? COLORS.gold : '#ffffff', 300);
    if (perfect) this.scene.cameras.main.shake(60, 0.004);
    this.mates.forEach((m) => m.setFace('happy'));
    this.boss.react(perfect ? 0.3 : 0.12);
  }

  onEmpty(): void {
    this.glassAt = performance.now();
    thud(this.c.audio, this.c.sfx, this.now);
    this.mates[Math.floor(Math.random() * 2)].setFace('shock');
  }

  onMiss(): void {
    this.mates.forEach((m) => m.setFace('sad'));
    this.boss.react(-0.4);
    sweat(this.scene, 300, 420);
    if (!this.boss.talking) this.boss.say(['분위기 깨네!', '목소리가 작아!', '잔 안 드나?', '막내 정신 안 차려?']);
  }

  onHoldStart(press: number, release: number): void {
    this.drinking = true;
    this.drinkStart = this.c.points[press].time;
    this.drinkEnd = this.c.points[release].time;
    this.nextGulp = this.lastT + 0.05;
    this.mates.forEach((m) => m.setFace('shock'));
  }

  onHoldEnd(_r: number, grade: Grade, auto: boolean): void {
    const was = this.drinking;
    this.drinking = false;
    this.glassAt = performance.now() - 260;
    if (grade === 'miss') {
      if (!auto || was) {
        this.shout('어허…', COLORS.miss);
        this.boss.react(-0.6);
        this.boss.say('남겼네? 한 잔 더!');
      }
      return;
    }
    this.liquid.height = 0;
    this.shout('캬~!');
    this.mates.forEach((m) => m.setFace('drunk'));
    this.boss.react(0.6);
    this.boss.say('크~ 이 맛이지!');
    this.scene.time.delayedCall(800, () => {
      this.liquid.height = 30;
    });
  }

  onUp(): void {
    if (!this.drinking) return;
  }

  onFinish(): void {
    clink(this.c.audio, this.c.sfx, this.now + 0.05, true);
    this.shout('2차 가자!');
    this.answerUntil = performance.now() + 900;
  }
}

export const toastDef: ViewDef = {
  create: () => new ToastView(),
  resultTitle: '회식 종료',
  comments: {
    S: ['건배 제창 자네가 다음부턴 해.', '이 박자감이면 노래방도 기대되는군!'],
    A: ['좋았어! 2차는 내가 쏘지.', '분위기 메이커 인정.'],
    B: ['박자가 반 박씩 밀리던데? 취했나?', '목소리가 좀 작았어. 한 잔 더 하지.'],
    C: ['자네 회식 싫어하지?', '건배를 자네 혼자 다른 박자에 하더군.'],
  },
};
