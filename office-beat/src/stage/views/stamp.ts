// 결재 도장: 서류가 컨베이어를 타고 도장 밑 노란 칸에 오는 순간 탭.
// hold = 두꺼운 보고서 (끝날 때까지 꾹 누르고 있기).

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { paperCue, stampHit, thud } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, burst } from '../art';
import { StageView, type ViewDef } from '../StageView';

const HIT_X = GAME_W / 2;
const BELT_Y = 600;
const STAMP_IDLE_Y = 470;
const STAMP_DOWN_Y = BELT_Y - 22;
const PAPER_W = 52;
const PAPER_H = 66;

const BOSS_MISS = ['어허…', '이거 누가 올렸어?', '집중 안 하나?', '다시 해 와!'];
const BOSS_GOOD = ['좋아 좋아', '일 잘하네?', '오~ 속도 봐라', '역시 우리 막내'];

class StampView extends StageView {
  readonly hint = '서류가 노란 칸에 오면 탭! 두꺼운 보고서는 꾹~';
  popupY = 690;
  private speed = 0;
  private presses: number[] = [];
  private papers = new Map<number, Phaser.GameObjects.Container>();
  private nextSpawn = 0;
  private belt!: Phaser.GameObjects.TileSprite;
  private stamp!: Phaser.GameObjects.Container;
  private stampAt = -1e9;
  private holding = false;
  private boss!: Boss;
  private combo = 0;

  protected build(): void {
    const s = this.scene;
    const top = this.c.top;
    const approachSec = this.c.chart.approachBeats * this.c.spb;
    this.speed = (GAME_W + 60 - HIT_X) / approachSec;
    this.presses = this.pressIndices();

    s.add.rectangle(GAME_W / 2, 0, GAME_W, 420, 0x26304a).setOrigin(0.5, 0);
    const win = s.add.graphics();
    win.fillStyle(0x3b4a6e, 1).fillRect(30, top + 90, 110, 80).fillRect(250, top + 90, 110, 80);
    win.lineStyle(3, 0x26304a).lineBetween(85, top + 90, 85, top + 170).lineBetween(305, top + 90, 305, top + 170);
    this.boss = new Boss(s, HIT_X, top + 260);
    this.boss.moveBubble(HIT_X + 95, top + 150);
    s.add.rectangle(GAME_W / 2, 420, GAME_W, 26, 0x8a5a3b).setOrigin(0.5, 0);

    if (!s.textures.exists('belt')) {
      const tex = s.textures.createCanvas('belt', 40, 80)!;
      const c = tex.getContext();
      c.fillStyle = '#3a3f4b';
      c.fillRect(0, 0, 40, 80);
      c.fillStyle = '#2c303a';
      c.fillRect(0, 0, 6, 80);
      tex.refresh();
    }
    s.add.rectangle(GAME_W / 2, BELT_Y, GAME_W, 96, 0x22262f);
    this.belt = s.add.tileSprite(GAME_W / 2, BELT_Y, GAME_W, 80, 'belt');
    s.add.rectangle(GAME_W / 2, BELT_Y + 52, GAME_W, 10, 0x15181e);
    const mark = s.add.graphics();
    mark.lineStyle(3, 0xffd23f, 0.7).strokeRoundedRect(HIT_X - PAPER_W / 2 - 6, BELT_Y - PAPER_H / 2 - 6, PAPER_W + 12, PAPER_H + 12, 8);

    const g = s.add.graphics();
    g.fillStyle(0x6b4a2f, 1).fillRoundedRect(-13, -90, 26, 70, 10);
    g.fillStyle(0x4a3220, 1).fillRoundedRect(-30, -24, 60, 24, 6);
    g.fillStyle(COLORS.accent, 1).fillRect(-30, -4, 60, 6);
    this.stamp = s.add.container(HIT_X, STAMP_IDLE_Y, [g]).setDepth(10);
  }

  cues(): ScheduledEvent[] {
    const approachSec = this.c.chart.approachBeats * this.c.spb;
    return this.presses.map((i) => ({ t: this.c.points[i].time - approachSec, play: (w, o) => paperCue(this.c.audio, o, w) }));
  }

  private paperX(i: number, t: number): number {
    return HIT_X + (this.c.points[i].time - t) * this.speed;
  }

  private makePaper(i: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const r = this.releaseFor(i);
    // 홀드: 뗄 때까지의 길이만큼 긴 보고서
    const extra = r >= 0 ? (this.c.points[r].time - this.c.points[i].time) * this.speed : 0;
    const rect = s.add.rectangle(extra / 2, 0, PAPER_W + extra, PAPER_H, r >= 0 ? 0xe9e1c8 : COLORS.paper).setStrokeStyle(2, 0xd8d1bf);
    const lines = s.add.graphics();
    lines.fillStyle(0xbfb8a6, 1);
    for (let k = 0; k < 4; k++) lines.fillRect(-18, -22 + k * 10, k === 3 ? 20 : 36, 3);
    const parts: Phaser.GameObjects.GameObject[] = [rect, lines];
    if (r >= 0) parts.push(text(s, extra / 2 + 10, 0, '두꺼운 보고서', 12, { color: '#8a7f63' }));
    return s.add.container(GAME_W + PAPER_W * 2, BELT_Y, parts).setDepth(5);
  }

  update(t: number): void {
    while (this.nextSpawn < this.presses.length && this.paperX(this.presses[this.nextSpawn], t) < GAME_W + PAPER_W) {
      const i = this.presses[this.nextSpawn++];
      this.papers.set(i, this.makePaper(i));
    }
    for (const [i, p] of this.papers) {
      const r = this.releaseFor(i);
      const tail = r >= 0 ? (this.c.points[r].time - this.c.points[i].time) * this.speed : 0;
      const x = this.paperX(i, t);
      if (x < -PAPER_W - tail) {
        p.destroy();
        this.papers.delete(i);
      } else p.setX(x);
    }
    this.belt.tilePositionX = t * this.speed;

    const e = performance.now() - this.stampAt;
    const f = this.holding ? 1 : e < 45 ? e / 45 : e < 160 ? 1 - (e - 45) / 115 : 0;
    this.stamp.setY(STAMP_IDLE_Y + (STAMP_DOWN_Y - STAMP_IDLE_Y) * f);

    this.boss.update();
    const beatPhase = (((t / this.c.spb) % 1) + 1) % 1;
    this.boss.root.setY(this.c.top + 260 + (beatPhase < 0.15 ? 3 : 0));
  }

  onHit(index: number, grade: 'perfect' | 'good', delta: number): void {
    const s = this.scene;
    const perfect = grade === 'perfect';
    this.stampAt = performance.now();
    stampHit(this.c.audio, this.c.sfx, this.now, perfect);
    this.combo++;
    this.boss.react(perfect ? 0.25 : 0.1);
    if (this.combo % 10 === 0) this.boss.say(BOSS_GOOD);
    const paper = this.papers.get(index);
    if (paper) {
      (paper.getAt(0) as Phaser.GameObjects.Rectangle).setFillStyle(this.releaseFor(index) >= 0 ? 0xe9e1c8 : COLORS.paper);
      const rel = Phaser.Math.Clamp(delta * this.speed, -22, 22);
      const ink = s.add.graphics();
      const col = perfect ? COLORS.accent : 0xd9776f;
      ink.lineStyle(3, col, 1).strokeCircle(0, 0, 18);
      const label = text(s, 0, 0, '결재', 11, { color: perfect ? COLORS.accentCss : '#d9776f' });
      const seal = s.add.container(rel, 6, [ink, label]);
      seal.setAngle(perfect ? Phaser.Math.Between(-6, 6) : Phaser.Math.Between(18, 30) * (Math.random() < 0.5 ? -1 : 1));
      paper.add(seal);
    }
    if (perfect) s.cameras.main.shake(70, 0.004);
  }

  onEmpty(): void {
    this.stampAt = performance.now();
    thud(this.c.audio, this.c.sfx, this.now);
  }

  onMiss(index: number): void {
    this.combo = 0;
    this.boss.react(-0.45);
    (this.papers.get(index)?.getAt(0) as Phaser.GameObjects.Rectangle | undefined)?.setFillStyle(0xc9c2b0);
    if (Math.random() < 0.5 && !this.boss.talking) this.boss.say(BOSS_MISS);
  }

  onHoldStart(): void {
    this.holding = true;
  }

  onHoldEnd(_r: number, grade: Grade): void {
    this.holding = false;
    this.stampAt = performance.now() - 45;
    if (grade === 'miss') {
      this.boss.react(-0.4);
      this.boss.say('끝까지 읽고 찍어야지!');
    } else {
      burst(this.scene, HIT_X, BELT_Y - 70, '꾸욱!', 26, COLORS.gold);
      this.boss.react(0.3);
    }
  }

  onUp(): void {
    this.holding = false;
  }
}

export const stampDef: ViewDef = {
  create: () => new StampView(),
  resultTitle: '결재 완료',
  comments: {
    S: ['결재 속도 실화냐? 내 자리 넘보지 마.', '자네 손목에 도장 달고 태어났나?'],
    A: ['오, 제법인데? 커피 한 잔 사지.', '이 정도면 승진 심사 때 기억해 두지.'],
    B: ['음… 나쁘진 않은데 몇 장 비뚤어졌어.', '그럭저럭. 근데 저건 왜 거꾸로 찍었나?'],
    C: ['자네… 이거 전부 반려야.', '도장을 찍으라 했지, 책상을 치라 했나?'],
  },
};
