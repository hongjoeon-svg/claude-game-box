// 퇴근 카드 찍기: 앞 사람이 "삑" 찍고 나가면, 두 박 뒤에 내가 "삑"! 시계가 정확히 18:00:00이 될 때 마지막 퇴근.
// double = 사원증 + 출입증 두 번 / hold = "카드 인식 중…" 떼라고 할 때까지 꾹
// 채보 events의 "countdown" = 마지막 노트 앞 3·2·1 카운트

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { beep, buzzer, crash, voice } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { ChartNote } from '../../rhythm/chart';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, Person, burst } from '../art';
import { StageView, mirrorCues, type ViewDef } from '../StageView';

const READER_X = 200;
const FLOOR_Y = 520;
const ENTER_X = 450;
/** 카드 찍을 때 서 있는 자리 (기둥 오른쪽) */
const WAIT_X = READER_X + 104;
const EXIT_X = -70;
const SHIRTS = [0x55a37a, 0xd58a5b, 0x9b6bd5, 0x7f8fa6, 0xd5c05b];

interface Pair {
  note: ChartNote;
  presses: number[];
  release: number;
  /** 내가 찍어야 하는 시각(첫 누름), 끝 시각 */
  t0: number;
  t1: number;
  mate: Person;
  me: Person;
  failed: boolean;
  done: boolean;
}

class PunchOutView extends StageView {
  readonly hint = '앞 사람 "삑" 두 박 뒤에 내 카드 "삑"! 인식 중엔 꾹~';
  popupY = 640;
  private pairs: Pair[] = [];
  private clock!: Phaser.GameObjects.Text;
  private count!: Phaser.GameObjects.Text;
  private light!: Phaser.GameObjects.Arc;
  private flaps!: Phaser.GameObjects.Graphics;
  private holdBar!: Phaser.GameObjects.Rectangle;
  private boss!: Boss;
  private finalTime = 0;
  private openUntil = -1;
  private lightUntil = 0;
  private lightColor = 0x4caf50;
  private holding: Pair | null = null;
  private lastT = 0;
  private countdowns: number[] = [];

  protected build(): void {
    const s = this.scene;
    const top = this.c.top;
    const presses = this.pressIndices();
    this.finalTime = presses.length ? this.c.points[presses[presses.length - 1]].time : this.sec(this.c.chart.lengthBeats);
    this.countdowns = this.c.chart.events.filter((e) => e.type === 'countdown').map((e) => this.sec(e.beat));

    // 로비
    s.add.rectangle(GAME_W / 2, 0, GAME_W, 844, 0xe4dccb).setOrigin(0.5, 0);
    const g = s.add.graphics();
    g.fillStyle(0xd2c8b2, 1).fillRect(0, FLOOR_Y - 10, GAME_W, 400);
    g.lineStyle(2, 0xc4b99f, 1);
    for (let x = -200; x < GAME_W + 200; x += 60) g.lineBetween(x, FLOOR_Y - 10, x + (x - GAME_W / 2) * 0.6, 844);
    g.fillStyle(0x8fb3d9, 1).fillRect(0, top + 220, 60, 250).fillRect(GAME_W - 60, top + 220, 60, 250); // 유리문
    g.fillStyle(0xffffff, 0.3).fillRect(10, top + 230, 12, 230).fillRect(GAME_W - 50, top + 230, 12, 230);
    text(s, 30, top + 205, 'EXIT', 13, { color: '#2e7d32' });

    // 시계
    s.add.rectangle(GAME_W / 2, top + 130, 250, 84, 0x111111).setStrokeStyle(4, 0x555555);
    this.clock = text(s, GAME_W / 2, top + 130, '17:59:00', 44, { color: '#ff3b30' });
    this.clock.setFontFamily('ui-monospace, Menlo, monospace');
    this.count = text(s, GAME_W / 2, 330, '', 90, { color: COLORS.gold }).setDepth(60).setStroke('#1b1f2a', 10).setAlpha(0);

    // 게이트
    this.flaps = s.add.graphics().setDepth(15);
    const pillar = s.add.graphics().setDepth(16);
    pillar.fillStyle(0x6b7280, 1).fillRoundedRect(READER_X + 30, FLOOR_Y - 110, 40, 120, 8);
    pillar.fillStyle(0x374151, 1).fillRoundedRect(READER_X + 26, FLOOR_Y - 128, 48, 28, 6);
    this.light = s.add.circle(READER_X + 50, FLOOR_Y - 114, 8, 0x333333).setDepth(17);
    this.holdBar = s.add.rectangle(READER_X + 26, FLOOR_Y - 140, 0, 6, 0xffd23f).setOrigin(0, 0.5).setDepth(17);

    // 지켜보는 부장님 (오른쪽 아래)
    this.boss = new Boss(s, GAME_W - 70, 700, 0.6, -1);
    this.boss.moveBubble(GAME_W - 180, 610);
    this.boss.root.setDepth(30);

    this.buildPairs();
  }

  private buildPairs(): void {
    this.notes().forEach(({ note, index }, n) => {
      const presses = this.c.points.flatMap((p, i) => (p.kind === 'press' && p.noteIndex === index ? [i] : []));
      if (!presses.length) return;
      const release = this.releaseFor(presses[0]);
      const t0 = this.c.points[presses[0]].time;
      const t1 = release >= 0 ? this.c.points[release].time : this.c.points[presses[presses.length - 1]].time;
      const mate = new Person(this.scene, ENTER_X, FLOOR_Y - 60, { shirt: SHIRTS[n % SHIRTS.length], long: n % 2 === 1, tie: n % 2 ? null : undefined });
      const me = new Person(this.scene, ENTER_X, FLOOR_Y - 60, { shirt: 0x5b7bd5 });
      me.root.add(text(this.scene, 0, -72, '나', 13, { color: '#1b1f2a' }));
      for (const p of [mate, me]) p.root.setDepth(14).setVisible(false);
      this.pairs.push({ note, presses, release, t0, t1, mate, me, failed: false, done: false });
    });
  }

  cues(): ScheduledEvent[] {
    const ctx = this.c.audio;
    const ev = mirrorCues(this.c, 2, (p, w, o) => {
      if (p.kind === 'press') beep(ctx, o, w, 1760, 0.08, 0.1);
      else beep(ctx, o, w, 2349, 0.16, 0.1);
    });
    // 카운트다운 "셋 둘 하나"
    this.countdowns.forEach((t, i) => {
      const pitch = 200 + i * 25;
      ev.push({ t, play: (w, o) => voice(ctx, o, w, pitch, 0.18, 0.16) });
    });
    return ev;
  }

  private personX(t: number, at: number, leaveAt: number): number {
    const spb = this.c.spb;
    if (t < at - 1.5 * spb) return ENTER_X;
    if (t < at) return WAIT_X + ((ENTER_X - READER_X - 60) * (at - t)) / (1.5 * spb);
    if (t < leaveAt) return WAIT_X;
    return WAIT_X + ((EXIT_X - READER_X - 60) * (t - leaveAt)) / spb;
  }

  update(t: number): void {
    this.lastT = t;
    const spb = this.c.spb;
    for (const p of this.pairs) {
      // 앞 사람: 2박 앞에서 찍고 바로 나감
      const mt0 = p.t0 - 2 * spb;
      const mt1 = p.t1 - 2 * spb;
      const mx = this.personX(t, mt0, mt1 + 0.1 * spb);
      p.mate.root.setVisible(t > mt0 - 1.6 * spb && mx > EXIT_X).setX(mx);
      p.mate.root.setY(FLOOR_Y - 60 - (mx !== WAIT_X ? Math.abs(Math.sin(t * 10)) * 4 : 0));
      // 나
      const leave = p.failed ? Infinity : p.done ? p.t1 + 0.1 * spb : Infinity;
      let x = this.personX(t, p.t0, leave);
      if (p.failed && t > p.t1 + spb) x = WAIT_X + (t - p.t1 - spb) * 260; // 쫓겨남 → 오른쪽으로
      p.me.root.setVisible(t > p.t0 - 1.6 * spb && x > EXIT_X && x < ENTER_X + 10).setX(x);
      p.me.root.setY(FLOOR_Y - 60 - (x !== WAIT_X ? Math.abs(Math.sin(t * 10 + 1)) * 4 : 0));
    }

    // 앞 사람이 찍을 때도 게이트 열림
    for (const p of this.pairs) {
      const mt = p.t1 - 2 * spb;
      if (t >= mt && t < mt + 0.05) {
        this.openUntil = Math.max(this.openUntil, t + 0.8 * spb);
        this.blink(0x4caf50);
      }
    }
    const open = t < this.openUntil;
    this.flaps.clear();
    this.flaps.fillStyle(0x9fd3ff, open ? 0.25 : 0.7);
    if (open) this.flaps.fillRect(READER_X - 40, FLOOR_Y - 70, 12, 70).fillRect(READER_X + 18, FLOOR_Y - 70, 12, 70);
    else this.flaps.fillRect(READER_X - 40, FLOOR_Y - 60, 70, 40);
    this.light.setFillStyle(performance.now() < this.lightUntil ? this.lightColor : 0x333333);

    if (this.holding) {
      const k = Phaser.Math.Clamp((t - this.holding.t0) / (this.holding.t1 - this.holding.t0), 0, 1);
      this.holdBar.width = 48 * k;
    } else this.holdBar.width = 0;

    // 시계: 마지막 노트 = 18:00:00
    const secs = Math.floor(18 * 3600 - Math.max(0, this.finalTime - t));
    const hh = Math.floor(secs / 3600);
    const mm = Math.floor((secs % 3600) / 60);
    const ss = secs % 60;
    this.clock.setText(`${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`);
    if (secs >= 18 * 3600 && !this.clock.getData('off')) this.clock.setData('off', true).setColor('#4cd964');

    // 카운트다운 숫자
    const passed = this.countdowns.filter((c) => c <= t).length;
    const left = this.countdowns.length - passed + 1;
    if (passed > 0 && t < this.finalTime) {
      const since = t - this.countdowns[passed - 1];
      this.count.setText(String(left - 1 || '')).setAlpha(Math.max(0, 1 - since / (spb * 0.9)));
      this.count.setScale(1 + Math.max(0, 0.3 - since));
    } else if (t < this.finalTime) this.count.setAlpha(0);
    this.boss.update();
  }

  private blink(color: number): void {
    this.lightColor = color;
    this.lightUntil = performance.now() + 220;
  }

  private pairOf(index: number): Pair | undefined {
    return this.pairs.find((p) => p.presses.includes(index));
  }

  private pass(p: Pair): void {
    p.done = true;
    p.me.setFace('happy');
    this.openUntil = this.lastT + 0.8 * this.c.spb;
  }

  onHit(index: number, grade: 'perfect' | 'good'): void {
    const p = this.pairOf(index);
    beep(this.c.audio, this.c.sfx, this.now, grade === 'perfect' ? 1980 : 1700, 0.09, 0.14);
    this.blink(0x4caf50);
    if (!p) return;
    const last = index === p.presses[p.presses.length - 1] && p.release < 0;
    if (last) {
      this.pass(p);
      if (p.t1 >= this.finalTime - 0.01) this.celebrate();
    } else if (p.release < 0) p.me.setFace('sneaky');
  }

  private celebrate(): void {
    this.count.setText('퇴근!').setAlpha(1).setScale(0.6).setFontSize(80);
    this.scene.tweens.add({ targets: this.count, scale: 1, duration: 200, ease: 'Back.Out' });
    crash(this.c.audio, this.c.sfx, this.now, 0.3);
    this.boss.react(1);
    this.boss.say('칼퇴 인정!', 1200);
    // 색종이
    for (let i = 0; i < 40; i++) {
      const r = this.scene.add.rectangle(Phaser.Math.Between(20, 370), -10, 8, 12, Phaser.Utils.Array.GetRandom([0xffd23f, 0xe8473c, 0x7cc6ff, 0x4caf50])).setDepth(70);
      this.scene.tweens.add({ targets: r, y: 900, angle: Phaser.Math.Between(-360, 360), x: r.x + Phaser.Math.Between(-60, 60), duration: Phaser.Math.Between(900, 1600), delay: i * 15, onComplete: () => r.destroy() });
    }
  }

  onEmpty(): void {
    beep(this.c.audio, this.c.sfx, this.now, 880, 0.05, 0.08);
    this.blink(0xff3b30);
  }

  onMiss(index: number): void {
    const p = this.pairOf(index);
    buzzer(this.c.audio, this.c.sfx, this.now);
    this.blink(0xff3b30);
    if (p && !p.failed) {
      p.failed = true;
      p.me.setFace('sad');
      burst(this.scene, WAIT_X, FLOOR_Y - 150, '삐빅!', 26, COLORS.accentCss);
      this.boss.react(-0.5);
      if (!this.boss.talking) this.boss.say(['야근하나?', '카드 거꾸로 댔지?', '내일 아침에 보지.'], 900);
      if (p.t1 >= this.finalTime - 0.01) this.clock.setColor('#ff3b30');
    }
  }

  onHoldStart(press: number): void {
    this.holding = this.pairOf(press) ?? null;
    this.holding?.me.setFace('sneaky');
  }

  onHoldEnd(r: number, grade: Grade, auto: boolean): void {
    const p = this.pairOf(this.c.releaseOf[r]);
    this.holding = null;
    if (!p) return;
    if (grade === 'miss') {
      if (auto && p.failed) return;
      buzzer(this.c.audio, this.c.sfx, this.now);
      this.blink(0xff3b30);
      burst(this.scene, WAIT_X, FLOOR_Y - 150, '다시 대 주세요', 20, COLORS.accentCss);
      p.failed = true;
      p.me.setFace('sad');
      this.boss.react(-0.4);
      return;
    }
    beep(this.c.audio, this.c.sfx, this.now, 2349, 0.16, 0.12);
    this.blink(0x4caf50);
    this.pass(p);
    if (p.t1 >= this.finalTime - 0.01) this.celebrate();
  }
}

export const punchoutDef: ViewDef = {
  create: () => new PunchOutView(),
  resultTitle: '퇴근 완료',
  comments: {
    S: ['6시 정각 퇴근. 이게 워라밸이지.', '자네 퇴근 박자는 국가대표급이야.'],
    A: ['깔끔하게 퇴근했군. 내일 봐.', '몇 번 삐빅 했지만 칼퇴는 칼퇴지.'],
    B: ['문 앞에서 왜 그렇게 버벅이나?', '카드를 좀 똑바로 대 봐.'],
    C: ['어차피 야근이야. 앉아.', '게이트가 자넬 거부하더군.'],
  },
};
