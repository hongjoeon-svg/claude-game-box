// 몰래 탭 닫기: 쇼핑몰 구경 중. 부장님 구두 소리 "뚜벅 뚜벅 뚜벅" 다음 박에 탭 → 엑셀 화면으로!
// 가짜 신호(채보 events의 "fake"): 가벼운 발소리 + 흥얼거림 = 옆자리 동료. 누르면 헛손질.
// double = 부장님이 "아 그리고~" 하고 한 번 더 봄 / hold = 부장님이 뒤에 서서 지켜보는 동안 꾹 (떠나면 떼기)

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { footstep, keyClick, swish, voice } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, Person, burst, sweat } from '../art';
import { StageView, type ViewDef } from '../StageView';

const AISLE_Y = 300;
const STOP_X = 290;
const WALK_BEATS = 3;

interface Visit {
  /** 도착(첫 누름) 시각, 떠나는 시각 */
  arrive: number;
  leave: number;
  presses: number[];
  release: number;
  fake: boolean;
  /** 부장님에게 들켰는지 */
  caught: boolean;
}

class TabCloseView extends StageView {
  readonly hint = '부장님 "뚜벅×3" 다음 박에 탭! 동료 발소리엔 가만히';
  popupY = 180;
  private visits: Visit[] = [];
  private boss!: Boss;
  private mate!: Person;
  private shop!: Phaser.GameObjects.Container;
  private excel!: Phaser.GameObjects.Container;
  private me!: Phaser.GameObjects.Container;
  private excelUntil = -1;
  private holding = false;
  private lastT = 0;
  private nextType = 0;
  private headAt = -1e9;

  protected build(): void {
    const s = this.scene;
    const top = this.c.top;
    this.buildVisits();

    // 사무실 뒤쪽 (통로)
    s.add.rectangle(GAME_W / 2, 0, GAME_W, 844, 0xd9dde3).setOrigin(0.5, 0);
    const bg = s.add.graphics();
    bg.fillStyle(0xc4cad3, 1).fillRect(0, top + 60, GAME_W, 150);
    bg.fillStyle(0xa8c6e0, 1).fillRect(30, top + 80, 100, 70).fillRect(260, top + 80, 100, 70);
    bg.fillStyle(0x7d8a99, 1).fillRect(170, top + 70, 50, 140);
    text(s, 195, top + 60, '영업2팀', 13, { color: '#4a5568' });

    this.boss = new Boss(s, -120, AISLE_Y, 0.55, -1);
    this.mate = new Person(s, -120, AISLE_Y + 20, { shirt: 0xd58a5b, long: true, tie: null, scale: 1.1 });
    this.mate.setFace('happy');
    const mug = s.add.graphics();
    mug.fillStyle(0xffffff, 1).fillRoundedRect(22, 10, 18, 22, 4);
    mug.lineStyle(3, 0xffffff, 1).strokeCircle(42, 20, 6);
    this.mate.root.add(mug);

    // 파티션
    s.add.rectangle(GAME_W / 2, 360, GAME_W, 80, 0x8f9db0).setOrigin(0.5, 0).setDepth(5);
    s.add.rectangle(GAME_W / 2, 360, GAME_W, 8, 0x6d7a8c).setOrigin(0.5, 0).setDepth(5);

    // 모니터
    s.add.rectangle(GAME_W / 2, 600, 70, 60, 0x2d3340).setDepth(6);
    s.add.rectangle(GAME_W / 2, 505, 330, 230, 0x1b1f2a).setDepth(6);
    this.shop = this.buildShop().setDepth(7);
    this.excel = this.buildExcel().setDepth(7).setVisible(false);
    // 책상
    s.add.rectangle(GAME_W / 2, 630, GAME_W, 220, 0xb0865f).setOrigin(0.5, 0).setDepth(8);
    s.add.rectangle(GAME_W / 2, 660, 220, 30, 0x2d3340).setDepth(8); // 키보드

    // 내 뒷모습
    const g = s.add.graphics();
    g.fillStyle(0x5b7bd5, 1).fillRoundedRect(-95, 40, 190, 160, 50);
    g.fillStyle(0xf2c9a0, 1).fillRect(-18, 20, 36, 30);
    g.fillStyle(0x2b2018, 1).fillCircle(0, -10, 62);
    g.fillStyle(0xf2c9a0, 1).fillEllipse(-62, -4, 16, 26).fillEllipse(62, -4, 16, 26);
    this.me = s.add.container(GAME_W / 2, 760, [g]).setDepth(9);
  }

  private buildShop(): Phaser.GameObjects.Container {
    const s = this.scene;
    const g = s.add.graphics();
    g.fillStyle(0xffffff, 1).fillRect(-155, -105, 310, 210);
    g.fillStyle(0xff6d3a, 1).fillRect(-155, -105, 310, 34);
    const items: [number, number, string, string][] = [
      [-100, -20, '안마의자', '1,990,000'],
      [0, -20, '캠핑의자', '89,000'],
      [100, -20, '게이밍 마우스', '59,900'],
    ];
    const parts: Phaser.GameObjects.GameObject[] = [g, text(s, -140, -88, '핫딜몰 ★오늘만 특가★', 14, { color: '#ffffff', origin: [0, 0.5] })];
    const colors = [0x8d6e63, 0x4caf50, 0x7e57c2];
    items.forEach(([x, y, name, price], i) => {
      g.fillStyle(colors[i], 1).fillRoundedRect(x - 38, y - 40, 76, 60, 8);
      parts.push(text(s, x, y + 32, name, 11, { color: '#333333' }));
      parts.push(text(s, x, y + 48, price + '원', 11, { color: '#e8473c' }));
    });
    g.fillStyle(0xff6d3a, 1).fillRoundedRect(40, 75, 100, 24, 8);
    parts.push(text(s, 90, 87, '장바구니 담기', 11, { color: '#ffffff' }));
    return s.add.container(GAME_W / 2, 500, parts);
  }

  private buildExcel(): Phaser.GameObjects.Container {
    const s = this.scene;
    const g = s.add.graphics();
    g.fillStyle(0xffffff, 1).fillRect(-155, -105, 310, 210);
    g.fillStyle(0x217346, 1).fillRect(-155, -105, 310, 34);
    g.lineStyle(1, 0xd0d7de, 1);
    for (let y = -55; y < 105; y += 20) g.lineBetween(-155, y, 155, y);
    for (let x = -105; x < 155; x += 62) g.lineBetween(x, -71, x, 105);
    const parts: Phaser.GameObjects.GameObject[] = [g, text(s, -140, -88, '3분기_매출현황_최종_진짜최종.xlsx', 12, { color: '#ffffff', origin: [0, 0.5] })];
    const nums = ['1,204', '983', '1,577', '2,031', '845', '1,390'];
    for (let r = 0; r < 6; r++) {
      parts.push(text(s, -130, -45 + r * 20, `${r + 1}월`, 11, { color: '#333333' }));
      for (let k = 0; k < 3; k++) parts.push(text(s, -70 + k * 62, -45 + r * 20, nums[(r + k) % nums.length], 11, { color: '#333333', bold: false }));
    }
    return s.add.container(GAME_W / 2, 500, parts);
  }

  private buildVisits(): void {
    for (const { note, beat } of this.notes()) {
      const presses = this.c.points.flatMap((p, i) => (p.kind === 'press' && this.c.chart.notes[p.noteIndex] === note ? [i] : []));
      const release = presses.length ? this.releaseFor(presses[0]) : -1;
      const last = release >= 0 ? this.c.points[release].time : this.c.points[presses[presses.length - 1]].time;
      this.visits.push({ arrive: this.sec(beat), leave: last, presses, release, fake: false, caught: false });
    }
    for (const e of this.c.chart.events) {
      if (e.type !== 'fake') continue;
      this.visits.push({ arrive: this.sec(e.beat), leave: this.sec(e.beat), presses: [], release: -1, fake: true, caught: false });
    }
    this.visits.sort((a, b) => a.arrive - b.arrive);
  }

  cues(): ScheduledEvent[] {
    const ev: ScheduledEvent[] = [];
    const ctx = this.c.audio;
    const spb = this.c.spb;
    for (const v of this.visits) {
      for (let k = WALK_BEATS; k >= 1; k--) ev.push({ t: v.arrive - k * spb, play: (w, o) => footstep(ctx, o, w, !v.fake, v.fake ? 0.35 : 0.4 + (3 - k) * 0.15) });
      if (v.fake) {
        // 흥얼흥얼 (높은 목소리)
        for (const [b, p] of [[2.5, 520], [2.25, 580], [1.5, 520], [1.25, 660]] as const) ev.push({ t: v.arrive - b * spb, play: (w, o) => voice(ctx, o, w, p, 0.1, 0.06) });
      } else {
        ev.push({ t: v.arrive - 0.5 * spb, play: (w, o) => voice(ctx, o, w, 105, 0.16, 0.12) }); // "흠"
      }
    }
    return ev;
  }

  /** 걷는 위치: 발소리 박마다 한 걸음씩 */
  private walkX(t: number, arrive: number, from: number, to: number): number {
    const k = (t - (arrive - WALK_BEATS * this.c.spb)) / this.c.spb; // 0..3
    if (k <= 0) return from;
    if (k >= WALK_BEATS) return to;
    const step = Math.floor(k);
    const f = k - step;
    const eased = step + Math.min(1, f / 0.4) ** 0.5;
    return from + ((to - from) * eased) / WALK_BEATS;
  }

  update(t: number): void {
    this.lastT = t;
    const spb = this.c.spb;
    // 지금 화면에 보일 방문 (부장님 / 동료)
    let bossX = -140;
    let bossY = AISLE_Y;
    let mateX = -140;
    for (const v of this.visits) {
      const start = v.arrive - WALK_BEATS * spb;
      const exit = v.leave + 1.5 * spb;
      if (t < start || t > exit + 0.1) continue;
      if (v.fake) {
        // 동료는 멈추지 않고 지나감
        const k = (t - start) / (exit - start);
        mateX = -80 + k * (GAME_W + 160);
        continue;
      }
      if (t <= v.arrive) bossX = this.walkX(t, v.arrive, -100, STOP_X);
      else if (t <= v.leave + 0.5 * spb) bossX = STOP_X;
      else bossX = STOP_X + ((t - v.leave - 0.5 * spb) / spb) * 260;
      if (t > v.arrive - 0.05 && t <= v.leave + 0.5 * spb) bossY = AISLE_Y - 8; // 기웃
    }
    this.boss.root.setPosition(bossX, bossY + Math.abs(Math.sin(t * 7)) * (bossX === STOP_X ? 0 : 4));
    this.boss.moveBubble(bossX - 100, bossY - 70);
    this.mate.root.setPosition(mateX, AISLE_Y + 30 + Math.abs(Math.sin(t * 9)) * 4);

    const excel = this.holding || t < this.excelUntil;
    this.excel.setVisible(excel);
    this.shop.setVisible(!excel);
    if (this.holding && t >= this.nextType) {
      keyClick(this.c.audio, this.c.sfx, this.now, 0.18);
      this.nextType = t + spb / 4;
    }
    const e = performance.now() - this.headAt;
    this.me.setX(GAME_W / 2 + (e < 150 ? Math.sin(e / 12) * 6 : 0));
    this.boss.update();
  }

  private visitOf(index: number): Visit | undefined {
    return this.visits.find((v) => v.presses.includes(index));
  }

  private toExcel(): void {
    swish(this.c.audio, this.c.sfx, this.now, true);
    keyClick(this.c.audio, this.c.sfx, this.now, 0.3, true);
    this.headAt = performance.now();
  }

  onHit(index: number, grade: 'perfect' | 'good'): void {
    const v = this.visitOf(index);
    this.toExcel();
    this.excelUntil = (v?.leave ?? this.lastT) + 1.2 * this.c.spb;
    if (v && this.c.points[index].part === 0 && v.release < 0) {
      this.boss.react(grade === 'perfect' ? 0.3 : 0.1);
      this.boss.say(v.presses.length > 1 ? ['아 그리고!', '참, 하나 더!'] : ['음, 열심히 하는군.', '엑셀 잘 쓰네?', '흠… 수고해.'], 700);
    }
    if (grade === 'good') sweat(this.scene, GAME_W / 2 + 50, 690);
  }

  onEmpty(t: number): void {
    // 괜히 찔려서 화면 전환
    this.toExcel();
    this.excelUntil = t + 0.8 * this.c.spb;
  }

  onMiss(index: number): void {
    const v = this.visitOf(index);
    if (v && !v.caught) {
      v.caught = true;
      this.boss.react(-1);
      this.boss.say(['이거 뭔가?!', '근무 시간에 쇼핑?!', '안마의자?!'], 1000);
      burst(this.scene, STOP_X, AISLE_Y - 110, '!!', 36, COLORS.accentCss);
    }
  }

  onHoldStart(): void {
    this.holding = true;
    this.nextType = this.lastT + this.c.spb / 4;
    this.boss.say('(뒤에서 지켜보는 중…)', 1600);
  }

  onHoldEnd(_r: number, grade: Grade, auto: boolean): void {
    this.holding = false;
    if (grade === 'miss') {
      if (auto) return;
      this.excelUntil = -1;
      this.boss.react(-1);
      this.boss.say('잠깐, 방금 그 창 뭐야?!', 1100);
      burst(this.scene, STOP_X, AISLE_Y - 110, '!!', 36, COLORS.accentCss);
      return;
    }
    this.excelUntil = this.lastT + 1.2 * this.c.spb;
    this.boss.react(0.5);
    this.boss.say('좋아, 계속 수고하게.', 800);
  }

  onFinish(): void {
    burst(this.scene, GAME_W / 2, 480, '결제 완료!', 30, COLORS.gold, 900);
  }
}

export const tabcloseDef: ViewDef = {
  create: () => new TabCloseView(),
  resultTitle: '무사히 퇴근 전',
  comments: {
    S: ['자네는 정말 일만 하는구먼. 존경스러워.', '엑셀을 그렇게 오래 띄워 놓다니, 기특해.'],
    A: ['요즘 일 열심히 하던데? 좋아.', '근데 아까 화면이 좀 주황색이던데…'],
    B: ['자네 모니터 깜빡거리던데, 고장 났나?', '흠… 뭔가 수상하단 말이야.'],
    C: ['자네 장바구니에 마사지기 담았던데?', '안마의자는 회사 돈으로 안 돼.'],
  },
};
