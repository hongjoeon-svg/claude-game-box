// 엘리베이터: 복도 끝에서 누가 "잠깐만요!" 하고 뛰어온다. 문 앞에 닿는 순간 [닫힘] 탭!
// 놓치면 그 사람이 타서 엘리베이터가 점점 미어터진다.
// double = 두 명이 연달아 / hold = 사장님 (도착할 때까지 [열림]을 꾹 누르고 있다가 떼기)

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { ding, doorSlam, footstep, voice } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, Person, burst, sweat } from '../art';
import { StageView, type ViewDef } from '../StageView';

const DOOR_L = 70;
const DOOR_R = 320;
const DOOR_T = 150;
const DOOR_B = 560;
const PANEL_W = (DOOR_R - DOOR_L) / 2;
const FAR_Y = 330;
const NEAR_Y = 500;

const SHIRTS = [0x5b7bd5, 0x55a37a, 0xd58a5b, 0x9b6bd5, 0x7f8fa6, 0xd5c05b];

interface Runner {
  p: Person;
  press: number;
  /** 도착(문 앞) 시각 */
  arrive: number;
  /** 출발 시각 */
  depart: number;
  x: number;
  vip: boolean;
  state: 'run' | 'slammed' | 'boarded' | 'waiting';
  doneAt: number;
}

class ElevatorView extends StageView {
  readonly hint = '사람이 문 앞에 오면 [닫힘] 탭! 사장님은 [열림] 꾹~';
  popupY = 610;
  private runners: Runner[] = [];
  private presses: number[] = [];
  private nextSpawn = 0;
  private doors!: Phaser.GameObjects.Graphics;
  private closeBtn!: Phaser.GameObjects.Container;
  private openBtn!: Phaser.GameObjects.Container;
  private crowdText!: Phaser.GameObjects.Text;
  private crowd: Person[] = [];
  private boss!: Boss;
  /** 문이 닫힌 곡 시간 */
  private slamAt = -99;
  private holdOpen = false;
  private btnAt = -1e9;
  private approachSec = 0;
  private lastT = 0;
  private drawnDoor = -1;

  protected build(): void {
    const s = this.scene;
    this.presses = this.pressIndices();
    this.approachSec = this.c.chart.approachBeats * this.c.spb;

    // 엘리베이터 안쪽 벽
    s.add.rectangle(GAME_W / 2, 0, GAME_W, 844, 0x8b93a3).setOrigin(0.5, 0);
    const wall = s.add.graphics();
    wall.fillStyle(0x9aa3b4, 1);
    for (let x = 0; x < GAME_W; x += 65) wall.fillRect(x + 4, 60, 57, 640);
    // 복도 (문 너머)
    const hall = s.add.graphics();
    hall.fillStyle(0xe8e2d0, 1).fillRect(DOOR_L, DOOR_T, DOOR_R - DOOR_L, DOOR_B - DOOR_T);
    hall.fillStyle(0xcfc6ad, 1).fillRect(DOOR_L, 380, DOOR_R - DOOR_L, DOOR_B - 380);
    hall.lineStyle(2, 0xb8ae92, 1);
    for (const x of [DOOR_L, 120, 195, 270, DOOR_R]) hall.lineBetween(195 + (x - 195) * 0.25, 380, x, DOOR_B);
    hall.fillStyle(0x6e7f99, 1).fillRect(170, 300, 50, 80); // 복도 끝 문
    hall.fillStyle(0x4caf50, 1).fillRect(176, 286, 38, 10); // 비상구 표시
    // 문틀 + 층 표시
    s.add.rectangle(GAME_W / 2, DOOR_T - 8, DOOR_R - DOOR_L + 30, 16, 0x5d6575);
    s.add.rectangle(DOOR_L - 7, (DOOR_T + DOOR_B) / 2, 14, DOOR_B - DOOR_T + 16, 0x5d6575);
    s.add.rectangle(DOOR_R + 7, (DOOR_T + DOOR_B) / 2, 14, DOOR_B - DOOR_T + 16, 0x5d6575);
    s.add.rectangle(GAME_W / 2, 100, 90, 40, 0x1b1f2a).setStrokeStyle(2, 0x5d6575);
    text(s, GAME_W / 2, 100, '1F ▲', 20, { color: '#ff7043' });

    this.doors = s.add.graphics().setDepth(20);

    // 바닥 + 조작 패널
    s.add.rectangle(GAME_W / 2, 700, GAME_W, 290, 0x6f7787).setOrigin(0.5, 0).setDepth(25);
    this.openBtn = this.makeButton(GAME_W / 2 - 60, 752, '◀ ▶', '열림');
    this.closeBtn = this.makeButton(GAME_W / 2 + 60, 752, '▶ ◀', '닫힘');
    this.crowdText = text(s, GAME_W / 2, 712, '탑승 인원 2명', 14, { color: '#ffffff' }).setDepth(26);

    // 같이 탄 사람들 (앞쪽): 부장님 + 나
    this.boss = new Boss(s, 52, 640, 0.55, 1);
    this.boss.root.setDepth(30);
    this.boss.moveBubble(150, 560);
  }

  private makeButton(x: number, y: number, icon: string, label: string): Phaser.GameObjects.Container {
    const s = this.scene;
    const g = s.add.graphics();
    g.fillStyle(0xc8ccd4, 1).fillCircle(0, 0, 34);
    g.lineStyle(4, 0x3d4454, 1).strokeCircle(0, 0, 34);
    const t = text(s, 0, -4, icon, 18, { color: '#2a2f3a' });
    const l = text(s, 0, 0, label, 12, { color: '#2a2f3a' });
    t.setY(-10);
    l.setY(14);
    return s.add.container(x, y, [g, t, l]).setDepth(28);
  }

  private glow(btn: Phaser.GameObjects.Container, on: boolean): void {
    if (btn.getData('on') === on) return;
    btn.setData('on', on);
    const g = btn.getAt(0) as Phaser.GameObjects.Graphics;
    g.clear();
    g.fillStyle(on ? 0xffd23f : 0xc8ccd4, 1).fillCircle(0, 0, 34);
    g.lineStyle(4, 0x3d4454, 1).strokeCircle(0, 0, 34);
    btn.setScale(on ? 0.94 : 1);
  }

  cues(): ScheduledEvent[] {
    const ev: ScheduledEvent[] = [];
    const ctx = this.c.audio;
    const spb = this.c.spb;
    for (const i of this.presses) {
      const t = this.c.points[i].time;
      const r = this.releaseFor(i);
      if (r >= 0) {
        // 사장님: "에헴" + 무거운 발소리 (도착까지 한 박마다)
        ev.push({ t: t - 2 * spb, play: (w, o) => voice(ctx, o, w, 110, 0.18, 0.16) });
        ev.push({ t: t - 1.5 * spb, play: (w, o) => voice(ctx, o, w, 98, 0.22, 0.16) });
        const end = this.c.points[r].time;
        for (let k = t - spb; k < end - 0.01; k += spb) ev.push({ t: k, play: (w, o) => footstep(ctx, o, w, true, 0.45) });
        continue;
      }
      // 뛰어오는 발소리 4번 + "잠깐만요!"
      for (const b of [2, 1.5, 1, 0.5]) ev.push({ t: t - b * spb, play: (w, o) => footstep(ctx, o, w, false, 0.3 + (2 - b) * 0.15) });
      const pitch = 210 + (i % 3) * 30;
      ev.push({ t: t - 1 * spb, play: (w, o) => voice(ctx, o, w, pitch, 0.08) });
      ev.push({ t: t - 0.75 * spb, play: (w, o) => voice(ctx, o, w, pitch * 1.12, 0.08) });
      ev.push({ t: t - 0.5 * spb, play: (w, o) => voice(ctx, o, w, pitch * 1.25, 0.14) });
    }
    ev.push({ t: this.sec(2), play: (w, o) => ding(ctx, o, w, 0.12) });
    return ev;
  }

  private spawn(i: number): void {
    const r = this.releaseFor(i);
    const vip = r >= 0;
    const arrive = vip ? this.c.points[r].time : this.c.points[i].time;
    const depart = this.c.points[i].time - this.approachSec;
    const p = new Person(this.scene, 195, FAR_Y, {
      shirt: vip ? 0x22252e : SHIRTS[i % SHIRTS.length],
      tie: vip ? 0xffc107 : undefined,
      long: !vip && i % 3 === 1,
      scale: 0.3,
    });
    p.root.setDepth(10);
    p.setFace(vip ? 'normal' : 'shock');
    if (vip) p.root.add(text(this.scene, 0, -78, '사장님', 14, { color: '#c98a00' }));
    this.runners.push({ p, press: i, arrive, depart, x: 195 + ((i * 37) % 60) - 30, vip, state: 'run', doneAt: 0 });
  }

  /** 문 닫힘 정도 0(열림)~1(닫힘) */
  private doorClosed(t: number): number {
    if (this.holdOpen) return 0;
    const e = t - this.slamAt;
    const shut = Math.min(0.35, this.c.spb * 0.6);
    if (e < 0) return 0;
    if (e < 0.05) return e / 0.05;
    if (e < shut) return 1;
    if (e < shut + 0.18) return 1 - (e - shut) / 0.18;
    return 0;
  }

  update(t: number): void {
    this.lastT = t;
    while (this.nextSpawn < this.presses.length && this.c.points[this.presses[this.nextSpawn]].time - this.approachSec <= t) this.spawn(this.presses[this.nextSpawn++]);

    for (const r of this.runners) {
      if (r.state === 'run' || r.state === 'waiting') {
        const span = Math.max(0.2, r.arrive - r.depart);
        const k = Phaser.Math.Clamp((t - r.depart) / span, 0, 1.15);
        const scale = 0.3 + 0.85 * k;
        const bob = r.vip ? Math.abs(Math.sin(t * 6)) * 2 : Math.abs(Math.sin(t * 16)) * 7;
        r.p.root.setScale(scale).setPosition(195 + (r.x - 195) * k, FAR_Y + (NEAR_Y - FAR_Y) * k - bob * scale);
      } else if (r.state === 'boarded') {
        const e = t - r.doneAt;
        r.p.root.setScale(1.15 + e * 2).setAlpha(Math.max(0, 1 - e * 4));
      }
    }
    this.runners = this.runners.filter((r) => {
      const gone = (r.state === 'slammed' || r.state === 'boarded') && t - r.doneAt > 0.6;
      if (gone) r.p.root.destroy();
      return !gone;
    });

    // 문
    const f = Math.round(this.doorClosed(t) * 50) / 50;
    if (f !== this.drawnDoor) this.drawDoors(f);

    const pressed = performance.now() - this.btnAt < 120;
    this.glow(this.closeBtn, pressed);
    this.glow(this.openBtn, this.holdOpen);
    this.boss.update();
    // 붐빌수록 부장님이 찌그러진다
    const squish = Math.min(0.35, this.crowd.length * 0.04);
    this.boss.root.setScale(0.55 * (1 - squish), 0.55 * (1 + squish * 0.4));
  }

  private drawDoors(f: number): void {
    this.drawnDoor = f;
    const g = this.doors;
    g.clear();
    const w = PANEL_W * f;
    g.fillStyle(0xb7bec9, 1).fillRect(DOOR_L, DOOR_T, w, DOOR_B - DOOR_T).fillRect(DOOR_R - w, DOOR_T, w, DOOR_B - DOOR_T);
    g.lineStyle(2, 0x7d8594, 1).strokeRect(DOOR_L, DOOR_T, w, DOOR_B - DOOR_T).strokeRect(DOOR_R - w, DOOR_T, w, DOOR_B - DOOR_T);
    if (f > 0.98) g.lineStyle(3, 0x5d6575, 1).lineBetween(GAME_W / 2, DOOR_T, GAME_W / 2, DOOR_B);
  }

  private nearest(index: number): Runner | undefined {
    return this.runners.find((r) => r.press === index);
  }

  onHit(index: number, grade: 'perfect' | 'good'): void {
    const r = this.nearest(index);
    if (r?.vip) {
      // 사장님 홀드 시작: [열림]을 누르고 기다린다
      this.holdOpen = true;
      r.state = 'waiting';
      voice(this.c.audio, this.c.sfx, this.now, 120, 0.12, 0.1);
      return;
    }
    this.btnAt = performance.now();
    this.slamAt = this.lastT;
    doorSlam(this.c.audio, this.c.sfx, this.now, grade === 'perfect');
    this.scene.cameras.main.shake(80, grade === 'perfect' ? 0.006 : 0.003);
    if (r) {
      r.state = 'slammed';
      r.doneAt = this.lastT;
      r.p.setFace('sad');
      this.scene.tweens.add({ targets: r.p.root, scaleX: r.p.root.scaleX * 1.25, scaleY: r.p.root.scaleY * 0.85, duration: 60 });
    }
    burst(this.scene, GAME_W / 2 + Phaser.Math.Between(-40, 40), 420, grade === 'perfect' ? '쾅!' : '쿵', 30, grade === 'perfect' ? COLORS.gold : '#ffffff');
    this.boss.react(0.2);
  }

  onEmpty(): void {
    this.btnAt = performance.now();
    this.slamAt = this.lastT;
    doorSlam(this.c.audio, this.c.sfx, this.now, false);
  }

  private board(r: Runner): void {
    r.state = 'boarded';
    r.doneAt = this.lastT;
    r.p.setFace('happy');
    // 엘리베이터 안 인원 추가 (앞쪽 가장자리부터 빼곡히)
    const n = this.crowd.length;
    const side = n % 2 === 0 ? 1 : -1;
    const x = GAME_W / 2 + side * (150 - Math.floor(n / 2) * 22) + Phaser.Math.Between(-6, 6);
    const p = new Person(this.scene, x, 655 + (n % 3) * 8, { shirt: SHIRTS[(n + 2) % SHIRTS.length], scale: 1.05, long: n % 4 === 3 });
    p.root.setDepth(29 - n * 0.01);
    p.setFace(n > 5 ? 'sad' : 'normal');
    this.crowd.push(p);
    this.crowdText.setText(`탑승 인원 ${this.crowd.length + 2}명${this.crowd.length >= 8 ? ' (정원 초과)' : ''}`);
    sweat(this.scene, 90, 560);
  }

  onMiss(index: number): void {
    const r = this.nearest(index);
    if (r && !r.vip) {
      this.board(r);
      this.boss.react(-0.35);
      if (!this.boss.talking) this.boss.say(['아이고 좁다…', '또 타네…', '숨 좀 쉬자!', '다음 거 타지…']);
    }
  }

  onHoldEnd(release: number, grade: Grade, auto: boolean): void {
    const press = this.c.releaseOf[release];
    const r = this.nearest(press);
    this.holdOpen = false;
    if (!r) return;
    if (grade === 'miss') {
      if (auto) {
        // [열림]을 아예 안 눌렀다 → 문이 닫혀 사장님이 못 탐 (그냥 지나감)
        r.state = 'slammed';
        r.doneAt = this.lastT;
        return;
      }
      // 너무 일찍 뗌 → 사장님 면전에서 문 쾅
      this.slamAt = this.lastT;
      doorSlam(this.c.audio, this.c.sfx, this.now, true);
      r.state = 'slammed';
      r.doneAt = this.lastT;
      r.p.setFace('shock');
      this.boss.react(-1);
      this.boss.say('사… 사장님!!!', 1400);
      return;
    }
    // 사장님 탑승 → 문 닫힘
    r.state = 'boarded';
    r.doneAt = this.lastT;
    r.p.setFace('happy');
    this.slamAt = this.lastT + 0.05;
    burst(this.scene, GAME_W / 2, 300, '고맙네~', 24, COLORS.gold, 700);
    this.boss.react(0.6);
    this.boss.say('(굽신굽신)');
  }

  onFinish(): void {
    ding(this.c.audio, this.c.sfx, this.now + 0.1, 0.15);
  }
}

export const elevatorDef: ViewDef = {
  create: () => new ElevatorView(),
  resultTitle: '엘리베이터 출발',
  comments: {
    S: ['자네 덕에 둘이서 쾌적하게 올라왔군.', '닫힘 버튼 연타 장인이구먼.'],
    A: ['몇 명 탔지만 숨은 쉴 만했네.', '사장님도 흐뭇해하시더군.'],
    B: ['좀 붐볐어. 내 넥타이 밟혔다고.', '자네 손이 한 박자 느려.'],
    C: ['결국 열두 명이 탔네…', '정원 초과 경보 처음 들어 봤어.'],
  },
};
